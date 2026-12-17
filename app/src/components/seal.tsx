import type { Status } from "@/lib/registry"

const marks: Record<Status, string> = {
  valid: "M78 101 L94 117 L124 84",
  revoked: "M80 80 L120 120 M120 80 L80 120",
  unknown: "M82 100 L118 100",
}

/**
 * Draws a SHA-256 fingerprint as a seal: 64 bars, one per hexadecimal digit, longer for a larger digit.
 * The same file always gives the same seal, and any change gives another one.
 */
export function Seal({ hash, status, className }: { hash?: string; status?: Status; className?: string }) {
  const digits = hash ? [...hash.slice(2)].map((digit) => parseInt(digit, 16)) : Array<number>(64).fill(3)
  return (
    <svg
      key={hash ?? "empty"}
      viewBox="0 0 200 200"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      className={className}
      role="img"
      aria-label={hash ? "Seal drawn from the fingerprint of this PDF" : "Empty seal"}
    >
      <circle cx="100" cy="100" r="44" strokeWidth="2" />
      {digits.map((digit, i) => (
        <g key={i} transform={`rotate(${(i * 360) / 64} 100 100)`} opacity={hash ? 1 : 0.35}>
          <line
            className={hash ? "seal-bar" : undefined}
            style={{ animationDelay: `${i * 5}ms` }}
            x1="100"
            x2="100"
            y1="50"
            y2={46 - digit * 2.6}
            strokeWidth="4"
          />
        </g>
      ))}
      {status && <path d={marks[status]} strokeWidth="7" strokeLinejoin="round" />}
    </svg>
  )
}
