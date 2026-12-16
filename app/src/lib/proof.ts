import { StandardMerkleTree } from "@openzeppelin/merkle-tree"
import { sha256 } from "ethers"

/** The JSON file given to each graduate of a class. */
export type DiplomaProof = {
  batchId: number
  diplomaHash: string
  proof: string[]
  merkleRoot: string
  contractAddress: string
  chainId: number
}

/** SHA-256 fingerprint of a file, calculated in the browser. The file is never sent anywhere. */
export async function fingerprint(file: Blob): Promise<string> {
  return sha256(new Uint8Array(await file.arrayBuffer()))
}

/**
 * Merkle tree of a class. Same convention as CertificateRegistry.sol and blockchain/scripts/merkle.js:
 * leaf = keccak256(keccak256(abi.encode(hash))), and each pair is sorted before hashing.
 */
export function buildBatch(hashes: string[]) {
  const tree = StandardMerkleTree.of(
    hashes.map((hash) => [hash]),
    ["bytes32"]
  )
  return { root: tree.root, proofs: hashes.map((_, i) => tree.getProof(i)) }
}

/** Reads a proof file and refuses anything that does not have the expected form. */
export function parseProof(text: string): DiplomaProof {
  const isHash = (value: unknown) => typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value)
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("This proof file is not valid JSON.")
  }
  const ok =
    Number.isSafeInteger(data?.batchId) &&
    data.batchId > 0 &&
    isHash(data.diplomaHash) &&
    isHash(data.merkleRoot) &&
    Array.isArray(data.proof) &&
    data.proof.every(isHash) &&
    /^0x[0-9a-f]{40}$/i.test(data.contractAddress) &&
    Number.isSafeInteger(data.chainId)
  if (!ok) throw new Error("This file is not a diploma proof, or part of it is missing.")
  return data
}
