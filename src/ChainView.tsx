import type { Connection } from './data/connections'
import { sourcesById } from './data/muscles'
import { EVIDENCE_LABELS, refName } from './labels'

function ChainLink({ connection }: { connection: Connection | null }) {
  if (!connection) return <p className="chain-link">sijaitsee kipukohdassa</p>
  return (
    <div className="chain-link">
      <p>{connection.description}</p>
      <p className="chain-meta">
        Näyttö: {EVIDENCE_LABELS[connection.evidence]} · Lähteet:{' '}
        {connection.sources.map((id, i) => {
          const source = sourcesById.get(id)
          const label = source?.label ?? id
          return (
            <span key={id}>
              {i > 0 && ', '}
              {source?.url ? (
                <a href={source.url} target="_blank" rel="noreferrer" title={source.citation}>
                  {label}
                </a>
              ) : (
                label
              )}
            </span>
          )
        })}
      </p>
    </div>
  )
}

type Props = {
  muscleId: string
  // From chainSteps: steps from the pain region to the muscle, and the link before each step.
  steps: string[]
  links: (Connection | null)[]
  // How many steps have lit up so far.
  lit: number
  onSelectMuscle: (id: string) => void
  // Tendons and fascia on the chain open their own info.
  onSelectStructure: (id: string) => void
}

export function ChainView({ muscleId, steps, links, lit, onSelectMuscle, onSelectStructure }: Props) {
  return (
    <section className="chain" aria-labelledby="chain-title">
      <h3 id="chain-title" tabIndex={-1} data-autofocus>
        Kytkösketju: {refName(`muscle:${muscleId}`)}
      </h3>
      <p className="source-hint">
        {links[0]?.type === 'referred_pain'
          ? 'Katkoviivan kaari mallissa: tämä on kuvattu heijastekipuna, ei jänteen tai kalvon kautta.'
          : 'Viiva mallissa kulkee samaa reittiä kipukohdasta lihakseen.'}
      </p>
      <ol className="chain-steps">
        {steps.map((ref, i) => (
          <li key={ref} className={i < lit ? 'lit' : undefined}>
            {i > 0 && <ChainLink connection={links[i - 1]} />}
            {ref.startsWith('structure:') ? (
              <button type="button" className="chain-node" onClick={() => onSelectStructure(ref.slice('structure:'.length))}>
                <span className="step">{i + 1}</span>
                <span className="name">{refName(ref)}</span>
              </button>
            ) : (
              <span className="chain-node">
                <span className="step">{i + 1}</span>
                <span className="name">{i === 0 ? `${refName(ref)} (kipukohta)` : refName(ref)}</span>
              </span>
            )}
          </li>
        ))}
      </ol>
      <button type="button" className="primary" onClick={() => onSelectMuscle(muscleId)}>
        Näytä lihaksen tiedot
      </button>
    </section>
  )
}
