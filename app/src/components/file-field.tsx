import {
  FileInput,
  FileInputDropzone,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
  FileInputTrigger,
} from "@ui-sdk/react/file-input"
import { cn } from "cn"
import { FileIcon, XIcon } from "lucide-react"
import { useState } from "react"

import { buttonVariants } from "@/components/ui/button"
import { Field, FieldDescription, FieldError, FieldTitle } from "@/components/ui/field"

type Props = {
  label: string
  description?: string
  kind: "PDF" | "JSON" | "keystore"
  multiple?: boolean
  disabled?: boolean
  error?: string
  files: File[]
  onChange: (files: File[]) => void
}

const accept = { PDF: [".pdf", "application/pdf"], JSON: [".json", "application/json"], keystore: undefined }

export function FileField({ label, description, kind, multiple, disabled, error, files, onChange }: Props) {
  const [rejected, setRejected] = useState(false)
  return (
    <Field data-invalid={rejected || !!error || undefined}>
      <FieldTitle>{label}</FieldTitle>
      <FileInput
        aria-label={label}
        accept={accept[kind]}
        multiple={multiple}
        disabled={disabled}
        value={files}
        onValueChange={(next) => {
          setRejected(false)
          onChange(next)
        }}
        onReject={() => setRejected(true)}
      >
        <FileInputDropzone className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-input p-3 data-dragging:border-primary data-dragging:bg-muted">
          <FileInputTrigger className={cn(buttonVariants({ variant: "outline", size: "lg" }))}>
            {multiple ? "Choose files" : "Choose file"}
          </FileInputTrigger>
          <span className="text-sm text-muted-foreground">or drop {multiple ? "them" : "it"} here</span>
        </FileInputDropzone>
        {!multiple && (
          <FileInputList aria-label={label} className="mt-2">
            <FileInputItem className="flex items-center gap-2 text-sm">
              {({ file }) => (
                <>
                  <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{file.name}</span>
                  <FileInputItemRemove
                    aria-label={`Remove ${file.name}`}
                    className={cn(buttonVariants({ variant: "ghost", size: "icon-sm" }))}
                  >
                    <XIcon />
                  </FileInputItemRemove>
                </>
              )}
            </FileInputItem>
          </FileInputList>
        )}
      </FileInput>
      {description && <FieldDescription>{description}</FieldDescription>}
      {error && <FieldError>{error}</FieldError>}
      {rejected && <FieldError>{kind === "PDF" ? "Only PDF files are accepted." : "Choose a .json file."}</FieldError>}
    </Field>
  )
}
