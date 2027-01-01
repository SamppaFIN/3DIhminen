import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { AREAS } from './areas'
import { AREA_CALLOUTS, type Callout, type CalloutTarget, chainCallouts, muscleCallouts, painCallouts, partCallouts, structureCallouts } from './callouts'
import { ChainView } from './ChainView'
import { meshesOf, structures } from './data/connections'
import { muscles } from './data/muscles'
import { layerParts, PART_KINDS, partByMesh } from './data/layerParts'
import { DepthRail } from './DepthRail'
import { Disclaimer } from './Disclaimer'
import { FirstVisitNotice } from './FirstVisitNotice'
import { type Action, IntentField } from './IntentField'
import { refName } from './labels'
import { MuscleInfo } from './MuscleInfo'
import { PainResults } from './PainResults'
import { hasSide, type Place, placeLabel, viewOf } from './places'
import {
  chainSteps,
  connectedMuscles,
  findPainSources,
  linkedStructures,
  type PainSources,
  structureLinks,
} from './search/painSearch'
import { SheetHandle, type SheetState } from './SheetHandle'
import { SourcesDialog } from './SourcesDialog'
import { StructureInfo } from './StructureInfo'
import { type Crumb, Trail } from './Trail'
import { useReveal } from './useReveal'
import { useStageInset, WIDE } from './useStageInset'
import { LayerPartInfo } from './LayerPartInfo'
import { atDepth, type Layer, type LayerVisibility, PEEL_ORDER, reveal } from './viewer/layers'
import type { PainPoint } from './viewer/PainPicker'
import type { BodyArea, BodySide } from './viewer/body'
import { DANCE_STYLES, type DanceStyle } from './viewer/dances'
import { type Side, sideOfPoint } from './viewer/mirror'
import { REGION_NAMES } from './viewer/regions'
import { type Emphasis, type Focus, Viewer } from './viewer/Viewer'
import { ViewerErrorBoundary } from './ViewerErrorBoundary'

// The skin, vessels, nerves and ligaments are shown only when asked for.
const DEFAULT_LAYERS: LayerVisibility = {
  skin: false,
  superficial: true,
  deep: true,
  connective: true,
  vessels: false,
  nerves: false,
  ligaments: false,
}

// Labels beside the model: how many on each side, and how wide.
const WIDE_LABELS = { maxPerSide: 10, labelWidth: 176 }
const PHONE_LABELS = { maxPerSide: 3, labelWidth: 116 }
// The chain's labels have a number too.
const PHONE_CHAIN_LABELS = { maxPerSide: 3, labelWidth: 140 }
const NO_CALLOUTS: Callout[] = []

const wideScreen = window.matchMedia(WIDE)
const watchWide = (onChange: () => void) => {
  wideScreen.addEventListener('change', onChange)
  return () => wideScreen.removeEventListener('change', onChange)
}

const findPart = (id: string) => layerParts.find((p) => p.id === id)
const partName = (id: string) => findPart(id)?.name.fi ?? id

// pain: results for a pain point. chain: one distant source's chain for that pain point.
// muscle: a muscle's info. structure: a tendon's or fascia's info. part: a vessel's, nerve's or ligament's info.
type Selection =
  | { kind: 'pain'; pain: PainPoint }
  | { kind: 'chain'; pain: PainPoint; muscleId: string }
  | { kind: 'muscle'; id: string }
  | { kind: 'structure'; id: string }
  | { kind: 'part'; id: string }
  | null

// One short line for screen readers when the panel changes, instead of reading the whole panel.
function statusText(selection: Selection, sources: PainSources | null): string {
  if (!selection) return ''
  if (selection.kind === 'muscle') return `Lihas: ${refName(`muscle:${selection.id}`)}`
  if (selection.kind === 'structure') return `Jänne tai kalvo: ${refName(`structure:${selection.id}`)}`
  if (selection.kind === 'part') {
    const part = findPart(selection.id)
    const kind = part ? PART_KINDS[part.layer] : ''
    return `${kind.charAt(0).toUpperCase()}${kind.slice(1)}: ${partName(selection.id)}`
  }
  if (selection.kind === 'chain') return `Kytkösketju: ${refName(`muscle:${selection.muscleId}`)}`
  const region = REGION_NAMES[selection.pain.region]
  if (!sources) return region
  const muscles = (n: number) => `${n} ${n === 1 ? 'lihas' : 'lihasta'}`
  const others = sources.localStructures.length + sources.localParts.length
  const structures = others > 0 ? ` ja ${others} ${others === 1 ? 'muu rakenne' : 'muuta rakennetta'}` : ''
  return `${region}: ${muscles(sources.local.length)}${structures} kipukohdassa, ${muscles(sources.distant.length)} kauempana`
}

// What a view is called on the trail.
function crumbLabel(selection: NonNullable<Selection>): string {
  if (selection.kind === 'muscle') return refName(`muscle:${selection.id}`)
  if (selection.kind === 'structure') return refName(`structure:${selection.id}`)
  if (selection.kind === 'part') return partName(selection.id)
  if (selection.kind === 'chain') return 'Kytkösketju'
  return REGION_NAMES[selection.pain.region]
}

function App() {
  const [layers, setLayers] = useState<LayerVisibility>(DEFAULT_LAYERS)
  const [resetKey, setResetKey] = useState(0)
  const [selection, setSelection] = useState<Selection>(null)
  // Earlier selections, so the panel can go back from a muscle to the previous view.
  const [history, setHistory] = useState<Selection[]>([])
  const [sheet, setSheet] = useState<SheetState>('half')
  // Hides the toolbar and the view button, so the model has the whole screen.
  const [toolsHidden, setToolsHidden] = useState(false)
  // An area jump applies until the selection changes; then the selection's own focus takes over.
  const [areaJump, setAreaJump] = useState<{ focus: Focus; selection: Selection } | null>(null)
  // false: the whole-body figure; true: the anatomy of the area zoomed into.
  const [showAnatomy, setShowAnatomy] = useState(false)
  // The side of the body being looked at: the camera frames muscles on this side.
  const [side, setSide] = useState<Side>('right')
  // The whole-body figure's skeleton dances in its place.
  const [dancing, setDancing] = useState(false)
  const [danceStyle, setDanceStyle] = useState<DanceStyle>('classic')
  // What is being written in the field; its suggestions take the panel's place.
  const [query, setQuery] = useState('')
  // The part of the body last jumped to.
  const [place, setPlace] = useState<Place | null>(null)
  const [turnKey, setTurnKey] = useState(0)
  // On phones the layers open from a button.
  const [layersOpen, setLayersOpen] = useState(false)
  const wide = useSyncExternalStore(watchWide, () => wideScreen.matches)
  const panelRef = useRef<HTMLElement>(null)
  const railRef = useRef<HTMLDivElement>(null)
  const inset = useStageInset(panelRef, railRef)

  const pain = selection?.kind === 'pain' || selection?.kind === 'chain' ? selection.pain : null
  const painSources = useMemo(
    () => (pain ? findPainSources(pain.nearby, pain.region) : null),
    [pain],
  )
  const selectedMuscle = selection?.kind === 'muscle' ? muscles.find((m) => m.id === selection.id) : undefined
  const connected = useMemo(() => (selectedMuscle ? connectedMuscles(selectedMuscle.id) : []), [selectedMuscle])
  const muscleStructures = useMemo(() => (selectedMuscle ? linkedStructures(selectedMuscle.id) : []), [selectedMuscle])
  const selectedStructure = selection?.kind === 'structure' ? structures.find((s) => s.id === selection.id) : undefined
  const links = useMemo(() => (selectedStructure ? structureLinks(selectedStructure.id) : null), [selectedStructure])
  const selectedPart = selection?.kind === 'part' ? findPart(selection.id) : undefined
  const chain = useMemo(() => {
    if (selection?.kind !== 'chain' || !painSources) return null
    const source = painSources.distant.find((d) => d.muscle.id === selection.muscleId)
    return source ? chainSteps(source, selection.pain.region) : null
  }, [selection, painSources])
  const lit = useReveal(chain?.steps.length ?? 0, chain)
  const chainRefs = useMemo(() => chain?.steps.slice(1), [chain])

  const toolsLabel = toolsHidden ? 'Näytä työkalut' : 'Piilota työkalut'

  const emphasis = useMemo<Emphasis | null>(() => {
    if (selectedMuscle) return { kind: 'muscle', muscle: selectedMuscle, connected }
    if (selectedStructure && links) return { kind: 'structure', structure: selectedStructure, connected: links.muscles }
    if (selectedPart) return { kind: 'part', part: selectedPart }
    if (chain) return { kind: 'chain', steps: chain.steps, lit }
    return painSources ? { kind: 'sources', sources: painSources } : null
  }, [selectedMuscle, connected, selectedStructure, links, selectedPart, chain, lit, painSources])

  // Depends on the selection itself, so choosing the same muscle again refocuses the camera.
  const selectionFocus = useMemo<Focus | null>(() => {
    if (selection?.kind === 'muscle' && selectedMuscle) {
      const { meshes, attachmentMeshes = [] } = selectedMuscle
      return { meshes, attachmentMeshes, aim: meshes, side }
    }
    if (selection?.kind === 'structure' && selectedStructure) {
      const { meshes } = selectedStructure
      return { meshes, attachmentMeshes: [], aim: meshes, side }
    }
    if (selection?.kind === 'part' && selectedPart) {
      const { meshes } = selectedPart
      return { meshes, attachmentMeshes: [], aim: meshes, side }
    }
    if (chain) return { meshes: chain.steps.flatMap(meshesOf), attachmentMeshes: [], aim: meshesOf(chain.steps.at(-1)!), side, include: pain?.point }
    return null
  }, [selection, selectedMuscle, selectedStructure, selectedPart, chain, side, pain])
  const focus = areaJump && areaJump.selection === selection ? areaJump.focus : selectionFocus

  // Leaves the selection, so the panel asks for the exact point.
  const goToPlace = (next: Place) => {
    const area = AREAS.find((a) => a.id === next.area)
    if (!area) return
    const meshes = [...area.meshes]
    const areaSide = next.side ?? (hasSide(next.area) ? side : 'right')
    setShowAnatomy(true)
    setDancing(false)
    setSide(areaSide)
    setHistory([])
    setSelection(null)
    setPlace({ ...next, side: areaSide, label: placeLabel({ ...next, side: areaSide }) })
    const view = viewOf(next.region) ?? ('view' in area ? area.view : undefined)
    const focus = { meshes, attachmentMeshes: [], aim: meshes, keepDirection: true, view, side: areaSide }
    setAreaJump({ focus, selection: null })
    setSheet((state) => (state === 'full' ? 'half' : state))
  }

  const goToArea = (area: BodyArea, bodySide?: BodySide) => {
    const areaSide = bodySide === 'centre' ? 'right' : bodySide
    goToPlace({ area, side: areaSide, label: '' })
  }

  const showWholeBody = () => {
    setShowAnatomy(false)
    setSelection(null)
    setHistory([])
    setSide('right')
    setPlace(null)
    setAreaJump(null)
    setLayers(DEFAULT_LAYERS)
    setResetKey((key) => key + 1)
  }

  // Move focus to the new view's heading: the button that changed the view is usually gone.
  useEffect(() => {
    const panel = panelRef.current
    if (!selection || !panel) return
    panel.scrollTop = 0
    panel.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
  }, [selection])

  // Changing the selection also puts the sheet half open, so what it shows is seen and the model
  // too. Stable, so handlePick below stays stable.
  const select = useCallback((next: NonNullable<Selection>) => {
    setQuery('')
    setSheet('half')
    setSelection(next)
  }, [])

  const revealLayers = (...shown: Layer[]) => setLayers(reveal(layers, ...shown))

  // Show the selected muscle's layer. Other muscles are see-through when dimmed, so a deep muscle
  // is visible without hiding the superficial ones.
  const selectMuscle = (id: string) => {
    const muscle = muscles.find((m) => m.id === id)
    if (!muscle) return
    revealLayers(muscle.layer as Layer)
    setShowAnatomy(true)
    setDancing(false)
    if (selection && !(selection.kind === 'muscle' && selection.id === id)) setHistory([...history, selection])
    select({ kind: 'muscle', id })
  }

  // Shows the tendon-and-fascia layer, like selectMuscle shows the muscle's.
  const selectStructure = (id: string) => {
    if (!structures.some((s) => s.id === id)) return
    revealLayers('connective')
    setShowAnatomy(true)
    setDancing(false)
    if (selection && !(selection.kind === 'structure' && selection.id === id)) setHistory([...history, selection])
    select({ kind: 'structure', id })
  }

  // Shows the part's layer, like selectMuscle shows the muscle's.
  const selectPart = (id: string) => {
    const part = findPart(id)
    if (!part) return
    revealLayers(part.layer)
    setShowAnatomy(true)
    setDancing(false)
    if (selection && !(selection.kind === 'part' && selection.id === id)) setHistory([...history, selection])
    select({ kind: 'part', id })
  }

  // Back to an earlier view: `index` is its place in the history.
  const goTo = (index: number, previous: NonNullable<Selection>) => {
    if (previous.kind === 'muscle') {
      const muscle = muscles.find((m) => m.id === previous.id)
      if (muscle) revealLayers(muscle.layer as Layer)
    }
    if (previous.kind === 'structure') revealLayers('connective')
    if (previous.kind === 'part') {
      const part = findPart(previous.id)
      if (part) revealLayers(part.layer)
    }
    setHistory(history.slice(0, index))
    select(previous)
  }

  // The chain runs through tendons and fascia to a muscle: their layers are shown.
  const openChain = (muscleId: string) => {
    if (!pain) return
    const muscle = muscles.find((m) => m.id === muscleId)
    revealLayers('connective', ...(muscle ? [muscle.layer as Layer] : []))
    select({ kind: 'chain', pain, muscleId })
  }

  // Stable, so the pick listeners are not re-attached on every render (e.g. during the chain animation).
  const handlePick = useCallback((picked: PainPoint) => {
    setHistory([])
    // Every layer under the skin is shown, so no source hides in a hidden or peeled layer.
    setLayers(DEFAULT_LAYERS)
    setSide(sideOfPoint(picked.point))
    select({ kind: 'pain', pain: picked })
  }, [select])

  // A tap on a shown vessel, nerve or ligament in the model starts afresh, like a pain pick. Stable,
  // like handlePick.
  const handlePickPart = useCallback((mesh: string) => {
    const part = partByMesh.get(mesh)
    if (!part) return
    setHistory([])
    select({ kind: 'part', id: part.id })
  }, [select])

  const openCallout = (target: CalloutTarget) => {
    if (target.kind === 'area') goToArea(target.area, target.side)
    else if (target.kind === 'muscle') selectMuscle(target.id)
    else if (target.kind === 'structure') selectStructure(target.id)
    else openChain(target.id)
  }

  const callouts = useMemo<Callout[]>(() => {
    if (!showAnatomy) return wide && !dancing ? AREA_CALLOUTS : NO_CALLOUTS
    if (chain && pain) return chainCallouts(pain, chain.steps, lit)
    if (pain && painSources) return painCallouts(pain, painSources)
    if (selectedMuscle) return muscleCallouts(selectedMuscle, muscleStructures, connected)
    if (selectedStructure && links) return structureCallouts(selectedStructure, links)
    return selectedPart ? partCallouts(selectedPart) : NO_CALLOUTS
  }, [showAnatomy, wide, dancing, chain, pain, lit, painSources, selectedMuscle, muscleStructures, connected, selectedStructure, links, selectedPart])

  const crumbs: Crumb[] = []
  if (showAnatomy) crumbs.push({ key: 'body', label: 'Koko keho', go: showWholeBody })
  // Skipped when the pain point picked there has the same name.
  const picked = [...history, selection].find((entry) => entry?.kind === 'pain' || entry?.kind === 'chain')
  if (place && !(picked && place.label.startsWith(crumbLabel({ ...picked, kind: 'pain' })))) {
    crumbs.push({ key: 'place', label: place.label, go: () => goToPlace(place) })
  }
  ;[...history, selection].forEach((entry, i) => {
    if (!entry) return
    if (entry.kind === 'chain') {
      const results = { kind: 'pain' as const, pain: entry.pain }
      crumbs.push({ key: `${i}-results`, label: crumbLabel(results), go: () => goTo(i, results) })
    }
    crumbs.push({ key: `${i}`, label: crumbLabel(entry), go: () => goTo(i, entry) })
  })

  const turn = () => setTurnKey((key) => key + 1)
  const dance = () => {
    showWholeBody()
    setDancing(true)
  }
  // Shows the anatomy where the person is, or the whole leg-to-head view from the figure.
  const showLayers = (next: LayerVisibility) => {
    setShowAnatomy(true)
    setDancing(false)
    setLayers(next)
  }
  const actions: Action[] = [
    { id: 'vessels', label: 'Näytä verisuonet', words: ['verisuon', 'suonet', 'valtimo', 'laskimo'], run: () => showLayers(reveal(layers, 'vessels')) },
    { id: 'nerves', label: 'Näytä hermot', words: ['hermot', 'hermosto'], run: () => showLayers(reveal(layers, 'nerves')) },
    { id: 'ligaments', label: 'Näytä nivelsiteet ja limapussit', words: ['nivelsit', 'limapuss'], run: () => showLayers(reveal(layers, 'ligaments')) },
    { id: 'bones', label: 'Näytä vain luut', words: ['luut', 'luusto', 'luuranko'], run: () => showLayers(atDepth(layers, PEEL_ORDER.length)) },
    { id: 'muscles', label: 'Näytä kaikki lihakset', words: ['lihakset', 'lihaksisto'], run: () => showLayers(atDepth(layers, PEEL_ORDER.indexOf('superficial'))) },
    { id: 'skin', label: 'Näytä iho', words: ['iho'], run: () => showLayers(atDepth(layers, 0)) },
    { id: 'turn', label: 'Käännä ympäri', words: ['käännä', 'kierrä'], run: turn },
    { id: 'body', label: 'Koko keho', words: ['koko', 'keho', 'alku'], run: showWholeBody },
    { id: 'dance', label: 'Luurankotanssi', words: ['tanssi', 'luurankot'], run: dance },
  ]

  const writing = query.trim() !== ''
  const asking = !selection && !place && !dancing

  return (
    <main data-anatomy={showAnatomy || undefined} data-bare={toolsHidden || undefined}>
      <h1 className="brand" hidden={toolsHidden}>
        Lihastohtori
      </h1>
      <div className="viewer">
        <p className="visually-hidden">
          3D-malli koko kehosta. Kipukohdan valinta mallista vaatii hiiren tai kosketuksen. Kehon osan voi
          valita myös nimilapuista tai kirjoittamalla. Lihaksia, jänteitä, kalvoja, verisuonia, hermoja ja
          nivelsiteitä voi hakea samasta kentästä. Zoomaamalla aivan lähelle päällimmäinen kerros kuoriutuu
          pois; kerrosvalitsin näyttää tilan.
        </p>
        <ViewerErrorBoundary>
          <Viewer
            layers={layers}
            onLayersChange={setLayers}
            resetKey={resetKey}
            turnKey={turnKey}
            showAnatomy={showAnatomy}
            firstModel={AREAS.find((area) => area.id === place?.area)?.model}
            onSelectBodyArea={goToArea}
            dancing={dancing}
            danceStyle={danceStyle}
            painPoint={pain}
            emphasis={emphasis}
            focus={focus}
            side={side}
            onPick={handlePick}
            onPickPart={handlePickPart}
            chain={chainRefs ? { refs: chainRefs, lit: lit - 1, referred: chain?.links[0]?.type === 'referred_pain' } : null}
            callouts={callouts}
            showCallouts={!toolsHidden}
            onOpenCallout={openCallout}
            inset={inset}
            {...(wide ? WIDE_LABELS : chain ? PHONE_CHAIN_LABELS : PHONE_LABELS)}
          />
        </ViewerErrorBoundary>
        <div className="corner">
          {showAnatomy && !toolsHidden && (
            <button type="button" className="icon-button layers-toggle" aria-expanded={layersOpen} aria-label="Kerrokset" title="Kerrokset" onClick={() => setLayersOpen(!layersOpen)}>
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
                <path d="m12 4 8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5" />
              </svg>
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-expanded={!toolsHidden}
            aria-label={toolsLabel}
            title={toolsLabel}
            onClick={() => setToolsHidden(!toolsHidden)}
          >
            {/* Arrows out: give the model the whole screen. Arrows in: bring the tools back. */}
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              {toolsHidden ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" /> : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
            </svg>
          </button>
        </div>
        {showAnatomy && !toolsHidden && (
          <div className="rail-place" ref={railRef} data-open={layersOpen || undefined}>
            <DepthRail layers={layers} onChange={setLayers} />
          </div>
        )}
        <div className="view-buttons" hidden={toolsHidden}>
          {showAnatomy ? (
            <button type="button" onClick={showWholeBody}>
              Koko keho
            </button>
          ) : (
            <button type="button" onClick={dancing ? () => setDancing(false) : dance}>
              {dancing ? 'Lopeta tanssi' : 'Luurankotanssi'}
            </button>
          )}
          {!dancing && (
            <button type="button" onClick={turn}>
              Käännä ympäri
            </button>
          )}
          {!showAnatomy && !dancing && (
            <button type="button" onClick={() => setResetKey((key) => key + 1)}>
              Palauta näkymä
            </button>
          )}
          {dancing && (
            <select className="dance-style" aria-label="Tanssityyli" value={danceStyle} onChange={(event) => setDanceStyle(event.target.value as DanceStyle)}>
              {(Object.keys(DANCE_STYLES) as DanceStyle[]).map((style) => (
                <option key={style} value={style}>
                  {DANCE_STYLES[style].label}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <aside className="panel" ref={panelRef} data-sheet={sheet} hidden={toolsHidden && !selection}>
        <p className="visually-hidden" role="status">
          {statusText(selection, painSources)}
        </p>
        <SheetHandle state={sheet} onChange={setSheet} />
        {asking && !writing && (
          <header className="ask">
            <h2>Mihin sattuu?</h2>
            <p>Napauta kehoa tai kerro omin sanoin.</p>
          </header>
        )}
        {!toolsHidden && (
          <IntentField
            query={query}
            onQuery={setQuery}
            placeholder={asking ? 'vasemman polven takana' : 'Kehon osa, lihas tai toiminto'}
            actions={actions}
            onSelectPlace={goToPlace}
            onSelectMuscle={selectMuscle}
            onSelectStructure={selectStructure}
            onSelectPart={selectPart}
            onFocus={() => setSheet('full')}
          />
        )}
        <div className="panel-body" hidden={writing}>
          <Trail crumbs={crumbs} />
          {pain && (
            <>
              <h2 className="region-name" tabIndex={-1} data-autofocus={selection?.kind === 'pain' || undefined}>
                {REGION_NAMES[pain.region]}
              </h2>
              {painSources && selection?.kind === 'pain' && (
                <PainResults
                  sources={painSources}
                  onSelectMuscle={selectMuscle}
                  onSelectStructure={selectStructure}
                  onSelectPart={selectPart}
                  onOpenChain={openChain}
                />
              )}
              {chain && selection?.kind === 'chain' && (
                <ChainView
                  muscleId={selection.muscleId}
                  steps={chain.steps}
                  links={chain.links}
                  lit={lit}
                  onSelectMuscle={selectMuscle}
                  onSelectStructure={selectStructure}
                />
              )}
              <Disclaimer />
            </>
          )}
          {selectedMuscle && (
            <MuscleInfo
              muscle={selectedMuscle}
              connected={connected}
              structures={muscleStructures}
              onSelectMuscle={selectMuscle}
              onSelectStructure={selectStructure}
            />
          )}
          {selectedStructure && links && (
            <StructureInfo
              structure={selectedStructure}
              links={links}
              onSelectMuscle={selectMuscle}
              onSelectStructure={selectStructure}
            />
          )}
          {selectedPart && <LayerPartInfo part={selectedPart} />}
          {!selection && place && (
            <>
              <h2 className="region-name">{place.label}</h2>
              <p className="empty-state">Napauta mallista kohtaa, johon sattuu.</p>
            </>
          )}
          {!selection && !dancing && !wide && (
            <ul className="chips" aria-label="Siirry alueelle">
              {AREAS.map((area) => (
                <li key={area.id}>
                  <button type="button" aria-pressed={place?.area === area.id} onClick={() => goToArea(area.id)}>
                    {area.label}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <SourcesDialog />
        </div>
      </aside>
      <FirstVisitNotice />
    </main>
  )
}

export default App
