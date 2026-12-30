// The way here: every earlier view of this search, each one press away.
export type Crumb = { key: string; label: string; go: () => void }

// The last crumb is the current view.
export function Trail({ crumbs }: { crumbs: Crumb[] }) {
  const back = crumbs.at(-2)
  if (!back) return null
  return (
    <nav className="trail" aria-label="Polku">
      <button type="button" className="trail-back" aria-label={`Takaisin: ${back.label}`} title={`Takaisin: ${back.label}`} onClick={back.go}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M19 12H5m6-6-6 6 6 6" />
        </svg>
      </button>
      <ol>
        {crumbs.map(({ key, label, go }, i) => (
          <li key={key}>
            {i < crumbs.length - 1 ? (
              <button type="button" onClick={go}>
                {label}
              </button>
            ) : (
              <span aria-current="page">{label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}
