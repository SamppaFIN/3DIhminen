import { useId, useState } from 'react'
import { searchStructures } from './data/connections'
import { PART_KINDS, type PartLayer, searchLayerParts } from './data/layerParts'
import { searchMuscles } from './data/muscles'
import { findPlaces, type Place, words } from './places'

// One field for everything: a place that hurts, in the person's own words ("vasemman polven takana
// sattuu"), a muscle or other structure by its Finnish or Latin name, or something to do.

export type Action = { id: string; label: string; words: string[]; run: () => void }

type Match = { key: string; name: string; latin?: string; hint: string; run: () => void }

type Props = {
  query: string
  onQuery: (query: string) => void
  placeholder: string
  actions: Action[]
  onSelectPlace: (place: Place) => void
  onSelectMuscle: (id: string) => void
  onSelectStructure: (id: string) => void
  onSelectPart: (id: string) => void
  onFocus: () => void
}

const PART_HINTS: Record<PartLayer, string> = PART_KINDS
const MIN_ACTION_LETTERS = 3

function findActions(query: string, actions: Action[]): Action[] {
  const tokens = words(query).filter((w) => w.length >= MIN_ACTION_LETTERS)
  return actions.filter((a) => a.words.some((stem) => tokens.some((t) => t.startsWith(stem) || stem.startsWith(t))))
}

export function IntentField({ query, onQuery, placeholder, actions, onSelectPlace, onSelectMuscle, onSelectStructure, onSelectPart, onFocus }: Props) {
  const id = useId()
  // The match the arrow keys are on; Enter opens it.
  const [active, setActive] = useState(0)

  // Places first: they are what most people come for. Then muscles, tendons and fascia, actions,
  // and vessels, nerves and ligaments.
  const matches: Match[] = [
    ...findPlaces(query).map((p) => ({ key: `place:${p.area}:${p.region ?? ''}`, name: p.label, hint: 'siirry tähän', run: () => onSelectPlace(p) })),
    ...searchMuscles(query).map((m) => ({ key: `muscle:${m.id}`, name: m.name.fi, latin: m.name.la, hint: 'lihas', run: () => onSelectMuscle(m.id) })),
    ...searchStructures(query).map((s) => ({ key: `structure:${s.id}`, name: s.name.fi, latin: s.name.la, hint: 'jänne tai kalvo', run: () => onSelectStructure(s.id) })),
    ...findActions(query, actions).map((a) => ({ key: `action:${a.id}`, name: a.label, hint: 'toiminto', run: a.run })),
    ...searchLayerParts(query).map((p) => ({ key: `part:${p.id}`, name: p.name.fi, latin: p.name.la, hint: PART_HINTS[p.layer], run: () => onSelectPart(p.id) })),
  ]
  const open = query.trim() !== ''

  const change = (next: string) => {
    onQuery(next)
    setActive(0)
  }
  const run = (match: Match) => {
    change('')
    match.run()
  }

  return (
    <div className="intent" role="search">
      <label className="visually-hidden" htmlFor={`${id}-input`}>
        Kirjoita, mihin sattuu, tai hae lihasta, jännettä, kalvoa, verisuonta, hermoa tai nivelsidettä suomeksi tai latinaksi
      </label>
      <div className="intent-field">
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="11" cy="11" r="6.5" />
          <path d="m16 16 4.5 4.5" />
        </svg>
        <input
          id={`${id}-input`}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={open && matches.length > 0 ? `${id}-${active}` : undefined}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="go"
          value={query}
          onFocus={onFocus}
          onChange={(event) => change(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && matches[active]) {
              event.preventDefault()
              event.currentTarget.blur()
              run(matches[active])
            } else if (event.key === 'Escape') change('')
            else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              if (matches.length === 0) return
              event.preventDefault()
              const next = (active + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length
              setActive(next)
              document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' })
            }
          }}
        />
      </div>
      {open && (
        <ul className="intent-results" id={`${id}-list`} role="listbox" aria-label="Ehdotukset">
          {matches.map((match, i) => (
            <li
              key={match.key}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              onPointerMove={() => setActive(i)}
              onClick={() => run(match)}
            >
              <span className="name">{match.name}</span>
              <span className="hint">
                {match.hint}
                {match.latin && (
                  <>
                    {' · '}
                    <i lang="la">{match.latin}</i>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {open && matches.length === 0 && (
        <p className="intent-empty" role="status">
          Ei osumia. Kokeile kehon osaa, esimerkiksi ”polven takana”, tai lihaksen nimeä.
        </p>
      )}
    </div>
  )
}
