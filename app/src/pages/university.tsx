import type { Wallet } from "ethers"
import { AlertCircleIcon } from "lucide-react"
import { useState } from "react"

import { FileField } from "@/components/file-field"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { isIssuer, unlock } from "@/lib/issuer"
import { explain, type NetworkName } from "@/lib/registry"
import { IssueForm } from "@/pages/issue"
import { RevokeForm } from "@/pages/revoke"

export function UniversityPage({ network }: { network: NetworkName }) {
  const [wallet, setWallet] = useState<Wallet>()
  const [allowed, setAllowed] = useState(true)

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-5 py-10 md:px-10 lg:py-16">
      <h1 className="text-4xl font-semibold">Issue and revoke diplomas</h1>
      {!wallet ? (
        <UnlockForm
          network={network}
          onUnlock={(opened, issuer) => {
            setWallet(opened)
            setAllowed(issuer)
          }}
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-y py-3 text-sm">
            <span className="text-muted-foreground">Signing as</span>
            <span className="font-medium break-all">{wallet.address}</span>
            <Button variant="outline" className="ml-auto" onClick={() => setWallet(undefined)}>
              Lock account
            </Button>
          </div>
          {!allowed && (
            <Alert variant="destructive">
              <AlertCircleIcon />
              <AlertTitle>This account does not have the ISSUER role</AlertTitle>
              <AlertDescription>The contract will refuse anything you try to issue or revoke.</AlertDescription>
            </Alert>
          )}
          <Tabs defaultValue="issue" className="gap-6">
            <TabsList aria-label="Action">
              <TabsTrigger value="issue" className="px-4">
                Issue
              </TabsTrigger>
              <TabsTrigger value="revoke" className="px-4">
                Revoke
              </TabsTrigger>
            </TabsList>
            <TabsContent value="issue">
              <IssueForm network={network} wallet={wallet} />
            </TabsContent>
            <TabsContent value="revoke">
              <RevokeForm network={network} wallet={wallet} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </main>
  )
}

type UnlockProps = { network: NetworkName; onUnlock: (wallet: Wallet, issuer: boolean) => void }

function UnlockForm({ network, onUnlock }: UnlockProps) {
  const [keystore, setKeystore] = useState<File[]>([])
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError("")
    try {
      const wallet = await unlock(await keystore[0].text(), password)
      onUnlock(wallet, await isIssuer(network, wallet.address))
    } catch (cause) {
      const text = explain(cause, network)
      setError(
        text.includes("incorrect password")
          ? "Wrong password for this account file."
          : text.includes("invalid JSON wallet")
            ? "This is not an account file."
            : text
      )
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="max-w-lg">
      <FieldGroup>
        <p className="text-muted-foreground">
          Open the University account first. Its key signs in this tab and is never sent or saved.
        </p>
        <FileField
          label="Account file"
          description="The file in network/secrets/issuer/keystore."
          kind="keystore"
          files={keystore}
          onChange={setKeystore}
        />
        <Field data-invalid={error ? true : undefined}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input
            id="password"
            type="password"
            autoComplete="off"
            aria-invalid={error ? true : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && <FieldError>{error}</FieldError>}
        </Field>
        <Button type="submit" size="lg" className="w-fit px-5" disabled={!keystore.length || !password || busy}>
          {busy && <Spinner data-icon="inline-start" />}
          {busy ? "Opening, this takes a few seconds" : "Open account"}
        </Button>
      </FieldGroup>
    </form>
  )
}
