// The app must build the same tree as the scripts already checked against the contract.
// Needs `npm install` in ../blockchain too.
import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { test } from "node:test"

import { buildBatch, fingerprint, parseProof } from "../src/lib/proof.ts"

const reference = createRequire(import.meta.url)("../../blockchain/scripts/merkle.js")
const texts = Array.from({ length: 12 }, (_, i) => `Fictional diploma ${i}`)

test("same fingerprints, root and proofs as the contract scripts", async () => {
  const hashes = await Promise.all(texts.map((text) => fingerprint(new Blob([text]))))
  assert.deepEqual(
    hashes,
    texts.map((text) => reference.fingerprint(text))
  )
  assert.deepEqual(buildBatch(hashes), reference.buildBatch(hashes))
})

test("a proof file must be complete and well formed", () => {
  const hash = "0x" + "ab".repeat(32)
  const good = {
    batchId: 1,
    diplomaHash: hash,
    proof: [hash],
    merkleRoot: hash,
    contractAddress: "0x" + "cd".repeat(20),
    chainId: 2027,
  }
  assert.deepEqual(parseProof(JSON.stringify(good)), good)
  for (const key of Object.keys(good)) {
    assert.throws(() => parseProof(JSON.stringify({ ...good, [key]: undefined })), /not a diploma proof/)
  }
  assert.throws(() => parseProof(JSON.stringify({ ...good, proof: ["0x12"] })), /not a diploma proof/)
  assert.throws(() => parseProof("not json"), /not valid JSON/)
  assert.throws(() => parseProof("null"), /not a diploma proof/)
})
