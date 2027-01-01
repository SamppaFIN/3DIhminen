// How well a link is known, as a line: unbroken for basic anatomy, dashed for cadaver studies, dashes
// and dots for experiments, dotted for contested ones. Always next to the same in words.
const DASHES: Record<string, string | undefined> = { cadaver_study: '6 3', experimental: '6 3.5 0.1 3.5', contested: '1 4' }

export function EvidenceMark({ evidence }: { evidence: string }) {
  return (
    <svg className="evidence" viewBox="0 0 24 8" width="24" height="8" aria-hidden="true">
      <path d="M2 4h20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={DASHES[evidence]} />
    </svg>
  )
}
