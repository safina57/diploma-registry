import { AlertCircleIcon } from "lucide-react"
import { cn } from "cn"
import { useState } from "react"

import { FileField } from "@/components/file-field"
import { Seal } from "@/components/seal"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { fingerprint, parseProof } from "@/lib/proof"
import { explain, networkLabels, verify, type NetworkName, type Status, type Verdict } from "@/lib/registry"

const titles: Record<Status, string> = { valid: "Valid", revoked: "Revoked", unknown: "Unknown or invalid" }
const panels: Record<Status, string> = {
  valid: "bg-primary text-primary-foreground",
  revoked: "bg-foreground text-background",
  unknown: "bg-input text-foreground",
}
const day = (date: Date) => date.toLocaleDateString("en-GB", { dateStyle: "long" })

export function CheckPage({ network }: { network: NetworkName }) {
  const [pdf, setPdf] = useState<File[]>([])
  const [proof, setProof] = useState<File[]>([])
  const [verdict, setVerdict] = useState<Verdict>()
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  const change = (set: (files: File[]) => void) => (files: File[]) => {
    set(files)
    setVerdict(undefined)
    setError("")
  }

  async function check(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    setVerdict(undefined)
    try {
      const hash = await fingerprint(pdf[0])
      setVerdict(await verify(network, hash, proof[0] && parseProof(await proof[0].text())))
    } catch (cause) {
      setError(explain(cause, network))
    }
    setBusy(false)
  }

  return (
    <main className="grid flex-1 lg:grid-cols-2">
      <form onSubmit={check} className="flex flex-col gap-8 px-5 py-10 md:px-10 lg:py-16">
        <div className="flex max-w-lg flex-col gap-3">
          <h1 className="text-4xl font-semibold text-balance">Is this diploma real?</h1>
          <p className="text-muted-foreground">
            Your computer calculates the fingerprint of the PDF and compares it with the register on your own node. The
            PDF is not sent anywhere. You need no account and pay nothing.
          </p>
        </div>
        <FieldGroup className="max-w-lg">
          <FileField label="Diploma" kind="PDF" disabled={busy} files={pdf} onChange={change(setPdf)} />
          <FileField
            label="Proof file (only for a diploma issued with a class)"
            description="A .json file that the graduate received with the diploma."
            kind="JSON"
            disabled={busy}
            files={proof}
            onChange={change(setProof)}
          />
          <Button type="submit" size="lg" className="w-fit px-5" disabled={!pdf.length || busy}>
            {busy && <Spinner data-icon="inline-start" />}
            Check diploma
          </Button>
          {error && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>The check could not be done</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </FieldGroup>
      </form>

      <section
        aria-live="polite"
        aria-label="Result"
        className={cn(
          "flex flex-col items-center justify-center gap-8 px-5 py-12 transition-colors duration-300 md:px-10",
          verdict ? panels[verdict.status] : "bg-muted text-muted-foreground"
        )}
      >
        <Seal hash={verdict?.hash} status={verdict?.status} className="w-full max-w-80" />
        {verdict ? (
          <div className="flex w-full max-w-md flex-col gap-4">
            <h2 className="text-5xl font-semibold">{titles[verdict.status]}</h2>
            <p>{verdict.message}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
              {[
                ["Issued", verdict.issuedAt && day(verdict.issuedAt)],
                ["Class", verdict.batch],
                ["Revoked", verdict.revokedAt && day(verdict.revokedAt)],
                ["Reason", verdict.reason],
                ["Network", networkLabels[network]],
                ["Fingerprint", verdict.hash],
              ].map(
                ([name, value]) =>
                  value && (
                    <div key={name} className="contents">
                      <dt>{name}</dt>
                      <dd className="font-medium break-all">{value}</dd>
                    </div>
                  )
              )}
            </dl>
          </div>
        ) : (
          <p className="max-w-xs text-center">
            Every PDF has its own seal, drawn from its fingerprint. The result will appear here.
          </p>
        )}
      </section>
    </main>
  )
}
