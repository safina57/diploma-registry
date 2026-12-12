// Merkle tree of a class. Convention (see CertificateRegistry.sol):
//   leaf = keccak256(keccak256(abi.encode(sha256Hash))), each pair is sorted before hashing.
// This is the "standard" tree of OpenZeppelin, made to match its MerkleProof contract.
const { createHash } = require("node:crypto");
const { StandardMerkleTree } = require("@openzeppelin/merkle-tree");

/** SHA-256 fingerprint of a file's bytes, as a 0x string. */
const fingerprint = (bytes) => "0x" + createHash("sha256").update(bytes).digest("hex");

/** Returns the root of a class and the proof of each diploma, in the order given. */
function buildBatch(hashes) {
  if (new Set(hashes).size !== hashes.length) throw new Error("The same diploma appears twice in the batch");
  const tree = StandardMerkleTree.of(hashes.map((h) => [h]), ["bytes32"]);
  return { root: tree.root, proofs: hashes.map((_, i) => tree.getProof(i)) };
}

module.exports = { fingerprint, buildBatch };
