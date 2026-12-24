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

/** A PDF starts with "%PDF-". The name of a file proves nothing about its content. */
export async function isPdf(file: Blob): Promise<boolean> {
  return (await file.slice(0, 5).text()) === "%PDF-"
}

/**
 * Name of the proof file of each PDF. PDFs from different folders can have the same name: each still gets its own
 * proof file, otherwise one would replace the other in the ZIP.
 */
export function proofNames(pdfNames: string[]): string[] {
  const used = new Set<string>()
  return pdfNames.map((pdfName) => {
    const base = pdfName.replace(/\.pdf$/i, "")
    let name = base
    for (let copy = 2; used.has(name.toLowerCase()); copy++) name = `${base} (${copy})`
    used.add(name.toLowerCase())
    return `${name}.proof.json`
  })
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
