import type { Wallet } from "ethers"
import { AlertCircleIcon, BanIcon } from "lucide-react"
import { useState } from "react"

import { FileField } from "@/components/file-field"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldTitle } from "@/components/ui/field"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { revoke } from "@/lib/issuer"
import { fingerprint, parseProof } from "@/lib/proof"
import { explain, reasons, type NetworkName } from "@/lib/registry"

export function RevokeForm({ network, wallet }: { network: NetworkName; wallet: Wallet }) {
  const [pdf, setPdf] = useState<File[]>([])
  const [proof, setProof] = useState<File[]>([])
  const [reason, setReason] = useState<string>()
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [done, setDone] = useState("")

  const change = (set: (files: File[]) => void) => (files: File[]) => {
    set(files)
    setError("")
    setDone("")
  }

  async function confirm() {
    setAsking(false)
    setBusy(true)
    setError("")
    setDone("")
    try {
      const hash = await fingerprint(pdf[0])
      const parsed = proof[0] && parseProof(await proof[0].text())
      const { block } = await revoke(network, wallet, hash, reasons.indexOf(reason!), parsed)
      setDone(`${pdf[0].name} is revoked since block ${block}.`)
    } catch (cause) {
      setError(explain(cause, network))
    }
    setBusy(false)
  }

  return (
    <FieldGroup className="max-w-lg">
      <FileField label="Diploma" kind="PDF" disabled={busy} files={pdf} onChange={change(setPdf)} />
      <FileField
        label="Proof file (only for a diploma issued with a class)"
        description="The other diplomas of the class stay valid."
        kind="JSON"
        disabled={busy}
        files={proof}
        onChange={change(setProof)}
      />
      <Field>
        <FieldTitle>Reason</FieldTitle>
        <ToggleGroup
          aria-label="Reason"
          variant="outline"
          deselectable={false}
          disabled={busy}
          value={reason ? [reason] : []}
          onValueChange={([value]) => setReason(value)}
          className="flex-wrap"
        >
          {reasons.slice(1).map((name) => (
            <ToggleGroupItem key={name} value={name} className="px-3">
              {name}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </Field>
      <Button
        size="lg"
        className="w-fit px-5"
        disabled={!pdf.length || !reason || busy}
        onClick={() => setAsking(true)}
      >
        {busy && <Spinner data-icon="inline-start" />}
        {busy ? "Waiting for the block" : "Revoke diploma"}
      </Button>
      {done && (
        <Alert role="status">
          <BanIcon />
          <AlertTitle>Diploma revoked</AlertTitle>
          <AlertDescription>{done}</AlertDescription>
        </Alert>
      )}
      {error && (
        <Alert variant="destructive">
          <AlertCircleIcon />
          <AlertTitle>The diploma was not revoked</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <AlertDialog open={asking} onOpenChange={setAsking}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Revoke this diploma?</AlertDialogTitle>
            <AlertDialogDescription>
              {pdf[0]?.name} will show as revoked to every recruiter. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it valid</AlertDialogCancel>
            <AlertDialogAction onClick={confirm}>Revoke diploma</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </FieldGroup>
  )
}
