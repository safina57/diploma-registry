import { Suspense, lazy, useEffect, useState } from "react"
import { cn } from "cn"

import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { networkLabels, networks, type NetworkName } from "@/lib/registry"
import { CheckPage } from "@/pages/check"

// Loaded when it is opened: a recruiter does not download the code that issues and signs.
const UniversityPage = lazy(async () => ({ default: (await import("@/pages/university")).UniversityPage }))

const names = Object.keys(networks) as NetworkName[]
const pages = { check: "Check a diploma", university: "University" }
const currentPage = () => (location.hash === "#university" ? "university" : "check")

export function App() {
  const [page, setPage] = useState(currentPage)
  const [network, setNetwork] = useState<NetworkName>("clique")

  useEffect(() => {
    const update = () => setPage(currentPage())
    addEventListener("hashchange", update)
    return () => removeEventListener("hashchange", update)
  }, [])

  // A new key clears the page when the network changes: results belong to one network.
  const Page = page === "check" ? CheckPage : UniversityPage
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-3 border-b px-5 py-3 md:px-10">
        <a href="#check" className="flex items-center gap-3 font-semibold">
          <img src="/insat.png" alt="INSAT" className="size-11" />
          Diploma registry
        </a>
        <nav className="flex gap-6">
          {Object.entries(pages).map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={page === id ? "page" : undefined}
              className={cn(
                "border-b-2 border-transparent py-2 hover:text-primary",
                page === id && "border-primary font-medium"
              )}
            >
              {label}
            </a>
          ))}
        </nav>
        <ToggleGroup
          aria-label="Network"
          variant="outline"
          spacing={0}
          deselectable={false}
          value={[network]}
          onValueChange={([value]) => value && setNetwork(value as NetworkName)}
          className="ml-auto"
        >
          {names.map((name) => (
            <ToggleGroupItem key={name} value={name} className="px-3">
              {networkLabels[name]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </header>
      <Suspense fallback={<main className="flex-1" />}>
        <Page key={`${page}-${network}`} network={network} />
      </Suspense>
    </div>
  )
}
