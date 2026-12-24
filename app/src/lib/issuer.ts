// Everything that needs the University key. Only the University page loads it: the Check page cannot sign.
import { Contract, Wallet, isError, type ContractTransactionResponse } from "ethers"

import type { DiplomaProof } from "./proof"
import { abi, explain, networks, provider, reader, type NetworkName } from "./registry"

/** Write access through the University node. */
const writer = (network: NetworkName, wallet: Wallet) =>
  new Contract(networks[network].address, abi, wallet.connect(provider(network, "university")))

/** Opens a keystore file. The key stays in this browser tab and signs there. */
export async function unlock(keystore: string, password: string): Promise<Wallet> {
  return (await Wallet.fromEncryptedJson(keystore, password)) as Wallet
}

export async function isIssuer(network: NetworkName, address: string): Promise<boolean> {
  const registry = reader(network)
  return registry.hasRole(await registry.ISSUER_ROLE(), address)
}

const BLOCK_TIMEOUT = 120_000 // far above the slowest PoW block measured (21 s)

/** Waits until the Verifier node has the transaction too, so a check right after finds it. */
async function confirm(network: NetworkName, transaction: ContractTransactionResponse) {
  const receipt = await transaction.wait(1, BLOCK_TIMEOUT).catch((cause) => {
    if (!isError(cause, "TIMEOUT")) throw cause
    throw new Error(
      `No block has included the transaction after ${BLOCK_TIMEOUT / 60_000} minutes. It is still waiting on the ` +
        `University node and may be confirmed later. Look for stopped or disconnected nodes with: ./net.sh status ${network}`,
      { cause }
    )
  })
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
