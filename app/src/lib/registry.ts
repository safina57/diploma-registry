import { Contract, JsonRpcProvider, Wallet, isError, type ContractTransactionResponse } from "ethers"

import clique from "../../../blockchain/deployments/clique.json"
import pow from "../../../blockchain/deployments/pow.json"
import type { DiplomaProof } from "./proof"

// The contract address comes from our own deployment files, never from a proof file.
// Otherwise a forged proof could point to a fake contract.
export const networks = { clique, pow }
export type NetworkName = keyof typeof networks
export const networkLabels: Record<NetworkName, string> = { clique: "Clique", pow: "PoW" }

export const reasons = ["None", "Issuing error", "Fraud", "Withdrawn", "Other"]

const abi = [
  "function ISSUER_ROLE() view returns (bytes32)",
  "function hasRole(bytes32 role, address account) view returns (bool)",
  "function verifyDiploma(bytes32 diplomaHash) view returns (uint8)",
  "function verifyBatchDiploma(uint256 batchId, bytes32 diplomaHash, bytes32[] proof) view returns (uint8)",
  "function diplomas(bytes32) view returns (uint64 issuedAt, uint64 revokedAt, uint8 reason)",
  "function batches(uint256) view returns (bytes32 merkleRoot, uint64 issuedAt, string label)",
  "function batchIdOf(bytes32) view returns (uint256)",
  "function issueDiploma(bytes32 diplomaHash)",
  "function issueBatch(bytes32 merkleRoot, string label) returns (uint256)",
  "function revokeDiploma(bytes32 diplomaHash, uint8 reason)",
  "function revokeBatchDiploma(uint256 batchId, bytes32 diplomaHash, bytes32[] proof, uint8 reason)",
  "error AccessControlUnauthorizedAccount(address account, bytes32 neededRole)",
  "error EmptyHash()",
  "error AlreadyRegistered(bytes32 value)",
  "error UnknownDiploma(bytes32 diplomaHash)",
  "error AlreadyRevoked(bytes32 diplomaHash)",
  "error ReasonRequired()",
]

const providers = new Map<string, JsonRpcProvider>()
function provider(network: NetworkName, node: "university" | "verifier") {
  const url = `${location.origin}/rpc/${network}/${node}`
  if (!providers.has(url)) {
    providers.set(
      url,
      new JsonRpcProvider(url, networks[network].chainId, { staticNetwork: true, pollingInterval: 1000 })
    )
  }
  return providers.get(url)!
}

/** Read only access through the Verifier node: every call is an eth_call. */
const reader = (network: NetworkName) => new Contract(networks[network].address, abi, provider(network, "verifier"))
/** Write access through the University node. */
const writer = (network: NetworkName, wallet: Wallet) =>
  new Contract(networks[network].address, abi, wallet.connect(provider(network, "university")))

export type Status = "valid" | "revoked" | "unknown"
export type Verdict = {
  status: Status
  hash: string
  message: string
  issuedAt?: Date
  batch?: string
  revokedAt?: Date
  reason?: string
}

const statuses: Status[] = ["unknown", "valid", "revoked"]
const toDate = (seconds: bigint) => new Date(Number(seconds) * 1000)

/** Checks a fingerprint, with its proof if the diploma was issued in a class. */
export async function verify(network: NetworkName, hash: string, proof?: DiplomaProof): Promise<Verdict> {
  const unknown = (message: string): Verdict => ({ status: "unknown", hash, message })
  const { address, chainId } = networks[network]
  const registry = reader(network)

  if (proof) {
    if (proof.chainId !== chainId || proof.contractAddress.toLowerCase() !== address.toLowerCase())
      return unknown(`This proof is not for the University's register on ${networkLabels[network]}.`)
    if (proof.diplomaHash.toLowerCase() !== hash) return unknown("This proof belongs to a different PDF.")
  }

  const batch = proof && (await registry.batches(proof.batchId))
  if (batch && batch.merkleRoot !== proof.merkleRoot.toLowerCase())
    return unknown("The Merkle root in this proof is not the one saved on the blockchain.")

  const status =
    statuses[
      Number(
        proof ? await registry.verifyBatchDiploma(proof.batchId, hash, proof.proof) : await registry.verifyDiploma(hash)
      )
    ]
  const record = await registry.diplomas(hash)
  // Revocations are saved by fingerprint, so a cancelled diploma of a class is recognised without its proof file.
  if (status === "unknown" && !proof && record.revokedAt)
    return {
      status: "revoked",
      hash,
      message: "The University issued this diploma with a class, then cancelled it.",
      revokedAt: toDate(record.revokedAt),
      reason: reasons[Number(record.reason)],
    }
  if (status === "unknown")
    return unknown(
      proof
        ? "The Merkle proof is incorrect. It does not connect this PDF to the class."
        : "No diploma matches this PDF. If it was issued with a class, add its proof file."
    )

  const verdict: Verdict = {
    status,
    hash,
    message: "",
    issuedAt: toDate(batch ? batch.issuedAt : record.issuedAt),
    batch: batch ? `${batch.label} (batch ${proof.batchId})` : undefined,
  }
  if (status === "valid")
    return { ...verdict, message: "This PDF is identical to the diploma issued by the University." }
  return {
    ...verdict,
    message: "The University issued this diploma, then cancelled it.",
    revokedAt: toDate(record.revokedAt),
    reason: reasons[Number(record.reason)],
  }
}

/** Opens a keystore file. The key stays in this browser tab and signs there. */
export async function unlock(keystore: string, password: string): Promise<Wallet> {
  return (await Wallet.fromEncryptedJson(keystore, password)) as Wallet
}

export async function isIssuer(network: NetworkName, address: string): Promise<boolean> {
  const registry = reader(network)
  return registry.hasRole(await registry.ISSUER_ROLE(), address)
}

/** Waits until the Verifier node has the transaction too, so a check right after finds it. */
async function confirm(network: NetworkName, transaction: ContractTransactionResponse) {
  const receipt = await transaction.wait()
  try {
    await provider(network, "verifier").waitForTransaction(transaction.hash, 1, 30_000)
  } catch {
    throw new Error(
      `The University node has it in block ${receipt!.blockNumber}, but the Verifier node does not. ` +
        `The nodes may be disconnected. Reconnect them with: ./net.sh join ${network}`
    )
  }
  return { block: receipt!.blockNumber, gas: Number(receipt!.gasUsed) }
}

export type Receipt = Awaited<ReturnType<typeof confirm>>

export async function issueOneByOne(
  network: NetworkName,
  wallet: Wallet,
  diplomas: { name: string; hash: string }[]
): Promise<Receipt[]> {
  const registry = writer(network, wallet)
  // Test every diploma first, so that one refusal does not leave the list half issued.
  for (const { name, hash } of diplomas) {
    try {
      await registry.issueDiploma.staticCall(hash)
    } catch (cause) {
      if (!isError(cause, "CALL_EXCEPTION")) throw cause
      throw new Error(`${name}: ${explain(cause, network)} Nothing was issued.`, { cause })
    }
  }
  let nonce = await provider(network, "university").getTransactionCount(wallet.address, "pending")
  const sent: ContractTransactionResponse[] = []
  for (const { hash } of diplomas) sent.push(await registry.issueDiploma(hash, { nonce: nonce++ }))
  return Promise.all(sent.map((transaction) => confirm(network, transaction)))
}

/** Registers a class. If it is already registered, returns its batch, so that lost proofs can be made again. */
export async function issueClass(network: NetworkName, wallet: Wallet, root: string, label: string) {
  const known = Number(await reader(network).batchIdOf(root))
  if (known) return { gas: 0, batchId: known, known: true }
  const receipt = await confirm(network, await writer(network, wallet).issueBatch(root, label))
  return { gas: receipt.gas, batchId: Number(await reader(network).batchIdOf(root)), known: false }
}

export async function revoke(
  network: NetworkName,
  wallet: Wallet,
  hash: string,
  reason: number,
  proof?: DiplomaProof
): Promise<Receipt> {
  const registry = writer(network, wallet)
  return confirm(
    network,
    proof
      ? await registry.revokeBatchDiploma(proof.batchId, hash, proof.proof, reason)
      : await registry.revokeDiploma(hash, reason)
  )
}

/** Turns an error into a sentence that says what to do. */
export function explain(error: unknown, network: NetworkName): string {
  if (isError(error, "CALL_EXCEPTION") && error.revert) {
    const messages: Record<string, string> = {
      AccessControlUnauthorizedAccount: "The contract refused: this account does not have the ISSUER role.",
      AlreadyRegistered: "The contract refused: this diploma or class is already registered.",
      UnknownDiploma:
        "The contract refused: this diploma is unknown. If it was issued with a class, add its proof file.",
      AlreadyRevoked: "The contract refused: this diploma is already revoked.",
      ReasonRequired: "Choose a reason for the revocation.",
    }
    return messages[error.revert.name] ?? `The contract refused: ${error.revert.name}.`
  }
  if (isError(error, "INSUFFICIENT_FUNDS")) return "This account has no test money to pay the gas."
  if (isError(error, "BAD_DATA"))
    return `The contract is not on this network. Deploy it with: npm run deploy:${network}`
  if (isError(error, "SERVER_ERROR") || isError(error, "TIMEOUT"))
    return `The ${networkLabels[network]} node does not answer. Start it with: ./net.sh up ${network}`
  if (error instanceof Error) return error.message
  return String(error)
}
