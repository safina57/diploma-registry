import { StandardMerkleTree } from "@openzeppelin/merkle-tree"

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
