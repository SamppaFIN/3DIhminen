import { useState } from 'react'
import { searchStructures } from './data/connections'
import { searchMuscles } from './data/muscles'
import { PART_KINDS, type PartLayer, searchLayerParts } from './data/layerParts'

type Match = { kind: 'muscle' | 'structure' | PartLayer; id: string; name: { fi: string; la?: string } }

type Props = {
  onSelectMuscle: (id: string) => void
  onSelectStructure: (id: string) => void
  onSelectPart: (id: string) => void
}

const KIND_LABELS: Record<Match['kind'], string> = {
  muscle: '',
  structure: ' · jänne tai kalvo',
  vessels: ` · ${PART_KINDS.vessels}`,
  nerves: ` · ${PART_KINDS.nerves}`,
  ligaments: ` · ${PART_KINDS.ligaments}`,
}

// Muscles first, then tendons and fascia, then vessels, nerves and ligaments.
export function MuscleSearch({ onSelectMuscle, onSelectStructure, onSelectPart }: Props) {
  const [query, setQuery] = useState('')
  const matches: Match[] = [
    ...searchMuscles(query).map((m) => ({ kind: 'muscle' as const, id: m.id, name: m.name })),
    ...searchStructures(query).map((s) => ({ kind: 'structure' as const, id: s.id, name: s.name })),
    ...searchLayerParts(query).map((p) => ({ kind: p.layer, id: p.id, name: p.name })),
  ]

  const select = (match: Match) => {
    if (match.kind === 'muscle') onSelectMuscle(match.id)
    else if (match.kind === 'structure') onSelectStructure(match.id)
    else onSelectPart(match.id)
    setQuery('')
  }

  return (
    <div className="search" role="search">
      <label className="visually-hidden" htmlFor="muscle-search">
        Hae lihasta, jännettä, kalvoa, verisuonta, hermoa tai nivelsidettä suomeksi tai latinaksi
      </label>
      <input
        id="muscle-search"
        type="search"
        placeholder="Hae lihasta tai kalvoa"
        autoComplete="off"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && matches.length > 0) select(matches[0])
          if (event.key === 'Escape') setQuery('')
        }}
      />
      {query.trim() && (
        <ul className="search-results" aria-label="Hakutulokset">
          {matches.length === 0 && <li className="search-empty">Ei osumia</li>}
          {matches.map((match) => (
            <li key={`${match.kind}:${match.id}`}>
              <button type="button" onClick={() => select(match)}>
                {match.name.fi} <i lang="la">{match.name.la}</i>
                {match.kind !== 'muscle' && <span className="search-kind">{KIND_LABELS[match.kind]}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
