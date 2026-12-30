import type { LayerPart } from './data/layerParts'
import { EvidenceMark } from './EvidenceMark'
import { EVIDENCE_LABELS, refName } from './labels'
import { type DistantSource, type PainSources, weakestEvidence } from './search/painSearch'

// Structural links show what the link rests on, not evidence that the muscle causes the pain.
function structuralSummary({ refs, path }: DistantSource): string {
  return `kautta: ${refs.slice(0, -1).map(refName).join(' → ')} · yhteyden näyttö: ${EVIDENCE_LABELS[weakestEvidence(path)]}`
}

function referredSummary({ path }: DistantSource): string {
  return `näyttö: ${EVIDENCE_LABELS[weakestEvidence(path)]}`
}

type SourceListProps = {
  sources: DistantSource[]
  summary: (source: DistantSource) => string
  onOpenChain: (muscleId: string) => void
}

function DistantList({ sources, summary, onOpenChain }: SourceListProps) {
  return (
    <ul className="source-list">
      {sources.map((source) => (
        <li key={source.muscle.id}>
          <button type="button" onClick={() => onOpenChain(source.muscle.id)}>
            <span className="name">{source.muscle.name.fi}</span>
            <span className="source-chain">
              <EvidenceMark evidence={weakestEvidence(source.path)} /> {summary(source)}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

type NamedListProps = { title: string; items: { id: string; name: { fi: string } }[]; onSelect: (id: string) => void }

function NamedList({ title, items, onSelect }: NamedListProps) {
  if (items.length === 0) return null
  return (
    <>
      <h5 className="source-subheading">{title}</h5>
      <ul className="source-list">
        {items.map((item) => (
          <li key={item.id}>
            <button type="button" onClick={() => onSelect(item.id)}>
              <span className="name">{item.name.fi}</span>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

const partsOf = (parts: LayerPart[], layer: LayerPart['layer']) => parts.filter((p) => p.layer === layer)

// Local muscles, tendons, fascia, nerves and ligaments open their info; distant muscles open the
// chain that links them to the pain point.
type Props = {
  sources: PainSources
  onSelectMuscle: (id: string) => void
  onSelectStructure: (id: string) => void
  onSelectPart: (id: string) => void
  onOpenChain: (muscleId: string) => void
}

export function PainResults({ sources, onSelectMuscle, onSelectStructure, onSelectPart, onOpenChain }: Props) {
  const { local, localStructures, localParts, distant } = sources
  const others = localStructures.length + localParts.length
  if (local.length === 0 && others === 0 && distant.length === 0) {
    return <p>Tähän kohtaan ei vielä ole kytköstietoja.</p>
  }
  const structural = distant.filter((d) => d.path[0].type !== 'referred_pain')
  const referred = distant.filter((d) => d.path[0].type === 'referred_pain')

  return (
    <section className="pain-results" aria-labelledby="pain-results-title">
      <h3 id="pain-results-title">Mistä kipu voi tulla</h3>
      {local.length + others > 0 && (
        <>
          <h4 className="source-heading">
            <span className="source-marker local" aria-hidden="true" /> Kipukohdassa
          </h4>
          {others > 0 && (
            <p className="source-hint">Rakenteet, jotka ovat kipukohdassa. Sijainti ei yksin kerro, että kipu tulee niistä.</p>
          )}
          <NamedList title="Lihakset" items={local} onSelect={onSelectMuscle} />
          <NamedList title="Jänteet ja kalvot" items={localStructures} onSelect={onSelectStructure} />
          <NamedList title="Hermot" items={partsOf(localParts, 'nerves')} onSelect={onSelectPart} />
          <NamedList title="Nivelsiteet ja limapussit" items={partsOf(localParts, 'ligaments')} onSelect={onSelectPart} />
        </>
      )}
      {distant.length > 0 && (
        <h4 className="source-heading">
          <span className="source-marker distant" aria-hidden="true" /> Kauempana
        </h4>
      )}
      {structural.length > 0 && (
        <>
          <h5 className="source-subheading">Jänteen tai kalvon kautta</h5>
          <p className="source-hint">
            Lihas on rakenteellisesti yhteydessä kipukohtaan. Yhteys ei yksin kerro, että kipu tulee siitä.
          </p>
          <DistantList sources={structural} summary={structuralSummary} onOpenChain={onOpenChain} />
        </>
      )}
      {referred.length > 0 && (
        <>
          <h5 className="source-subheading">Heijastekipu</h5>
          <p className="source-hint">Tutkimuksissa kuvattu kipu, joka tuntuu muualla kuin lihaksessa itsessään.</p>
          <DistantList sources={referred} summary={referredSummary} onOpenChain={onOpenChain} />
        </>
      )}
    </section>
  )
}
