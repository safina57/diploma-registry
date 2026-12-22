import type { Wallet } from "ethers"
import { strToU8, zipSync } from "fflate"
import { AlertCircleIcon, DownloadIcon } from "lucide-react"
import { useState } from "react"

import { FileField } from "@/components/file-field"
import { Seal } from "@/components/seal"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { buildBatch, fingerprint, type DiplomaProof } from "@/lib/proof"
import { explain, issueClass, issueOneByOne, networks, type NetworkName } from "@/lib/registry"

type Diploma = { name: string; hash: string }
type Result = { gas: number; known?: boolean; proofs?: DiplomaProof[] }

function save(name: string, data: Blob) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(data)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
const proofName = (diploma: Diploma) => diploma.name.replace(/\.pdf$/i, "") + ".proof.json"
const proofText = (proof: DiplomaProof) => JSON.stringify(proof, null, 2) + "\n"

export function IssueForm({ network, wallet }: { network: NetworkName; wallet: Wallet }) {
  const [files, setFiles] = useState<File[]>([])
  const [diplomas, setDiplomas] = useState<Diploma[]>([])
  const [mode, setMode] = useState("class")
  const [label, setLabel] = useState("")
  const [result, setResult] = useState<Result>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function choose(next: File[]) {
    setFiles(next)
    setResult(undefined)
    setError("")
    setDiplomas(await Promise.all(next.map(async (file) => ({ name: file.name, hash: await fingerprint(file) }))))
  }

  async function issue(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const hashes = diplomas.map((diploma) => diploma.hash)
      if (new Set(hashes).size !== hashes.length) throw new Error("The same PDF is in the list twice. Remove one.")
      if (mode === "single") {
        const receipts = await issueOneByOne(network, wallet, hashes)
        setResult({ gas: receipts.reduce((sum, receipt) => sum + receipt.gas, 0) })
      } else {
        const { root, proofs } = buildBatch(hashes)
        const { batchId, gas, known } = await issueClass(network, wallet, root, label.trim())
        const { address, chainId } = networks[network]
        setResult({
          gas,
          known,
          proofs: hashes.map((diplomaHash, i) => ({
            batchId,
            diplomaHash,
            proof: proofs[i],
            merkleRoot: root,
            contractAddress: address,
            chainId,
          })),
        })
      }
    } catch (cause) {
      setError(explain(cause, network))
    }
    setBusy(false)
  }

  function downloadAll(proofs: DiplomaProof[]) {
    const entries = proofs.map((proof, i) => [proofName(diplomas[i]), strToU8(proofText(proof))])
    save(`proofs-batch-${proofs[0].batchId}.zip`, new Blob([zipSync(Object.fromEntries(entries))]))
  }

  const count = `${diplomas.length} ${diplomas.length === 1 ? "diploma" : "diplomas"}`
  return (
    <form onSubmit={issue} className="flex flex-col gap-8">
      <FieldGroup className="max-w-lg">
        <FileField label="Diplomas" kind="PDF" multiple files={files} onChange={choose} />
        <Field>
          <FieldTitle>How to issue them</FieldTitle>
          <ToggleGroup
            aria-label="How to issue them"
            variant="outline"
            spacing={0}
            deselectable={false}
            disabled={busy || !!result}
            value={[mode]}
            onValueChange={([value]) => value && setMode(value)}
          >
            <ToggleGroupItem value="class" className="px-3">
              As a class
            </ToggleGroupItem>
            <ToggleGroupItem value="single" className="px-3">
              One by one
            </ToggleGroupItem>
          </ToggleGroup>
          <FieldDescription>
            {mode === "class"
              ? "One transaction saves the Merkle root. Each graduate receives a proof file."
              : "One transaction for each diploma. No proof file is needed."}
          </FieldDescription>
        </Field>
        {mode === "class" && (
          <Field>
            <FieldLabel htmlFor="label">Class name</FieldLabel>
            <Input
              id="label"
              placeholder="GL5 2027"
              maxLength={40}
              disabled={busy || !!result}
              value={label}
              onChange={(event) => setLabel(event.target.value)}
            />
            <FieldDescription>It is public and permanent. Do not write the name of a person.</FieldDescription>
          </Field>
        )}
        {!result && (
          <Button
            type="submit"
            size="lg"
            className="w-fit px-5"
            disabled={busy || !diplomas.length || (mode === "class" && !label.trim())}
          >
            {busy && <Spinner data-icon="inline-start" />}
            {busy ? "Waiting for the block" : diplomas.length ? `Issue ${count}` : "Issue"}
          </Button>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertCircleIcon />
            <AlertTitle>The issue is not confirmed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
      </FieldGroup>

      {result && (
        <div role="status" className="flex flex-col items-start gap-4 bg-primary p-6 text-primary-foreground">
          <h2 className="text-2xl font-semibold">
            {result.known
              ? `Already issued as batch ${result.proofs![0].batchId}`
              : `${count} issued${result.proofs ? ` as batch ${result.proofs[0].batchId}` : ""}`}
          </h2>
          <p>
            {result.known
              ? "No transaction was sent. The proofs were made again from these PDFs."
              : `Gas used: ${result.gas.toLocaleString("en-GB")}.`}
            {result.proofs &&
              " Give each graduate their PDF and proof file. Download the proofs now: the blockchain keeps only the root."}
          </p>
          <div className="flex flex-wrap gap-3">
            {result.proofs && (
              <Button type="button" variant="secondary" size="lg" onClick={() => downloadAll(result.proofs!)}>
                <DownloadIcon data-icon="inline-start" />
                Download all proofs
              </Button>
            )}
            <Button type="button" variant="secondary" size="lg" onClick={() => choose([])}>
              Issue other diplomas
            </Button>
          </div>
        </div>
      )}

      {diplomas.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Seal</TableHead>
              <TableHead>File</TableHead>
              <TableHead>SHA-256 fingerprint</TableHead>
              {result?.proofs && <TableHead>Proof</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {diplomas.map((diploma, i) => (
              <TableRow key={i}>
                <TableCell>
                  <Seal hash={diploma.hash} className="size-10 text-primary" />
                </TableCell>
                <TableCell>{diploma.name}</TableCell>
                <TableCell title={diploma.hash}>
                  {diploma.hash.slice(0, 14)}…{diploma.hash.slice(-8)}
                </TableCell>
                {result?.proofs && (
                  <TableCell>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label={`Download the proof of ${diploma.name}`}
                      onClick={() => save(proofName(diploma), new Blob([proofText(result.proofs![i])]))}
                    >
                      <DownloadIcon />
                    </Button>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </form>
  )
}
