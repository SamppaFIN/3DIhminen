import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AREAS } from './areas'
import { ChainView } from './ChainView'
import { meshesOf, structures } from './data/connections'
import { muscles } from './data/muscles'
import { layerParts, PART_KINDS, partByMesh } from './data/layerParts'
import { Disclaimer } from './Disclaimer'
import { FirstVisitNotice } from './FirstVisitNotice'
import { refName } from './labels'
import { MuscleInfo } from './MuscleInfo'
import { MuscleSearch } from './MuscleSearch'
import { PainResults } from './PainResults'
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
import { useReveal } from './useReveal'
import { LayerPartInfo } from './LayerPartInfo'
import type { Layer, LayerVisibility } from './viewer/layers'
import type { PainPoint } from './viewer/PainPicker'
import type { BodyArea, BodySide } from './viewer/body'
import { DANCE_STYLES, type DanceStyle } from './viewer/dances'
import { type Side, sideOfPoint } from './viewer/mirror'
import { REGION_NAMES } from './viewer/regions'
import { type Emphasis, type Focus, Viewer } from './viewer/Viewer'
import { ViewerErrorBoundary } from './ViewerErrorBoundary'

// The second part is dropped on phones to fit the toolbar; the group label keeps the context.
const LAYER_LABELS: Record<Layer, [string, string]> = {
  superficial: ['Pinnalliset', ' lihakset'],
  deep: ['Syvät', ' lihakset'],
  connective: ['Jänteet', ' ja kalvot'],
  vessels: ['Verisuonet', ''],
  nerves: ['Hermot', ''],
  ligaments: ['Nivelsiteet', ' ja limapussit'],
}
// The vessels, nerves and ligaments are shown only when asked for.
const DEFAULT_LAYERS: LayerVisibility = {
  superficial: true,
  deep: true,
  connective: true,
  vessels: false,
  nerves: false,
  ligaments: false,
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

// The back button names the view it returns to.
function backLabel(previous: NonNullable<Selection>): string {
  if (previous.kind === 'muscle') return refName(`muscle:${previous.id}`)
  if (previous.kind === 'structure') return refName(`structure:${previous.id}`)
  if (previous.kind === 'part') return partName(previous.id)
  if (previous.kind === 'chain') return 'Takaisin kytkösketjuun'
  return 'Takaisin tuloksiin'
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
  const panelRef = useRef<HTMLElement>(null)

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
    if (chain) return { meshes: chain.steps.flatMap(meshesOf), attachmentMeshes: [], aim: meshesOf(chain.steps.at(-1)!), side }
    return null
  }, [selection, selectedMuscle, selectedStructure, selectedPart, chain, side])
  const focus = areaJump && areaJump.selection === selection ? areaJump.focus : selectionFocus

  const jumpToArea = (id: string, areaSide: Side) => {
    const area = AREAS.find((a) => a.id === id)
    if (!area) return
    const meshes = [...area.meshes]
    setShowAnatomy(true)
    setDancing(false)
    setSide(areaSide)
    const view = 'view' in area ? area.view : undefined
    const focus = { meshes, attachmentMeshes: [], aim: meshes, keepDirection: true, view, side: areaSide }
    setAreaJump({ focus, selection })
  }

  // A part of the whole-body figure was clicked.
  const selectBodyArea = (area: BodyArea, bodySide: BodySide) => {
    jumpToArea(area, bodySide === 'left' ? 'left' : 'right')
  }

  const showWholeBody = () => {
    setShowAnatomy(false)
    setSelection(null)
    setHistory([])
    setSide('right')
    setResetKey((key) => key + 1)
  }

  // Move focus to the new view's heading: the button that changed the view is usually gone.
  useEffect(() => {
    const panel = panelRef.current
    if (!selection || !panel) return
    panel.scrollTop = 0
    panel.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
  }, [selection])

  // Changing the selection also opens a collapsed sheet, so what it shows is seen. Stable, so
  // handlePick below stays stable.
  const select = useCallback((next: NonNullable<Selection>) => {
    setSheet((state) => (state === 'collapsed' ? 'half' : state))
    setSelection(next)
  }, [])

  // Show the selected muscle's layer. Other muscles are see-through when dimmed, so a deep muscle
  // is visible without hiding the superficial ones.
  const selectMuscle = (id: string) => {
    const muscle = muscles.find((m) => m.id === id)
    if (!muscle) return
    setLayers({ ...layers, [muscle.layer]: true })
    setShowAnatomy(true)
    setDancing(false)
    if (selection && !(selection.kind === 'muscle' && selection.id === id)) setHistory([...history, selection])
    select({ kind: 'muscle', id })
  }

  // Shows the tendon-and-fascia layer, like selectMuscle shows the muscle's.
  const selectStructure = (id: string) => {
    if (!structures.some((s) => s.id === id)) return
    setLayers({ ...layers, connective: true })
    setShowAnatomy(true)
    setDancing(false)
    if (selection && !(selection.kind === 'structure' && selection.id === id)) setHistory([...history, selection])
    select({ kind: 'structure', id })
  }

  // Shows the part's layer, like selectMuscle shows the muscle's.
  const selectPart = (id: string) => {
    const part = findPart(id)
    if (!part) return
    setLayers({ ...layers, [part.layer]: true })
    setShowAnatomy(true)
    setDancing(false)
    if (selection && !(selection.kind === 'part' && selection.id === id)) setHistory([...history, selection])
    select({ kind: 'part', id })
  }

  const goBack = () => {
    const previous = history.at(-1)
    if (!previous) return
    if (previous.kind === 'muscle') {
      const muscle = muscles.find((m) => m.id === previous.id)
      if (muscle) setLayers({ ...layers, [muscle.layer]: true })
    }
    if (previous.kind === 'structure') setLayers({ ...layers, connective: true })
    if (previous.kind === 'part') {
      const part = findPart(previous.id)
      if (part) setLayers({ ...layers, [part.layer]: true })
    }
    setHistory(history.slice(0, -1))
    select(previous)
  }

  // The chain runs through tendons and fascia to a muscle: their layers are shown.
  const openChain = (muscleId: string) => {
    if (!pain) return
    const muscle = muscles.find((m) => m.id === muscleId)
    setLayers({ ...layers, connective: true, ...(muscle ? { [muscle.layer]: true } : {}) })
    select({ kind: 'chain', pain, muscleId })
  }

  // Stable, so the pick listeners are not re-attached on every render (e.g. during the chain animation).
  const handlePick = useCallback((picked: PainPoint) => {
    setHistory([])
    // Every layer is shown, so no source hides in a hidden or peeled layer.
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

  return (
    <main>
      <h1 className="visually-hidden">Lihastohtori</h1>
      <div className="viewer">
        <p className="visually-hidden">
          3D-malli koko kehosta. Kehon osan valinta ja kipukohdan valinta mallista vaativat hiiren tai
          kosketuksen. Lihaksia, jänteitä, kalvoja, verisuonia, hermoja ja nivelsiteitä voi hakea hakukentästä. Zoomaamalla aivan lähelle päällimmäinen kerros
          kuoriutuu pois; kerrosvalitsin näyttää tilan.
        </p>
        <ViewerErrorBoundary>
          <Viewer
            layers={layers}
            onLayersChange={setLayers}
            resetKey={resetKey}
            showAnatomy={showAnatomy}
            onSelectBodyArea={selectBodyArea}
            dancing={dancing}
            danceStyle={danceStyle}
            painPoint={pain}
            emphasis={emphasis}
            focus={focus}
            side={side}
            onPick={handlePick}
            onPickPart={handlePickPart}
          />
        </ViewerErrorBoundary>
        <div className="toolbar" hidden={toolsHidden}>
          <MuscleSearch onSelectMuscle={selectMuscle} onSelectStructure={selectStructure} onSelectPart={selectPart} />
          <select
            className="area-select"
            aria-label="Siirry alueelle"
            value=""
            onChange={(event) => jumpToArea(event.target.value, side)}
          >
            <option value="" disabled>
              Siirry
            </option>
            {AREAS.map((area) => (
              <option key={area.id} value={area.id}>
                {area.label}
              </option>
            ))}
          </select>
          <div className="layer-toggles" role="group" aria-label="Kerrokset" hidden={!showAnatomy}>
            {(Object.keys(LAYER_LABELS) as Layer[]).map((layer) => (
              <button
                key={layer}
                type="button"
                aria-pressed={layers[layer]}
                onClick={() => setLayers({ ...layers, [layer]: !layers[layer] })}
              >
                {LAYER_LABELS[layer][0]}
                <span className="wide-only">{LAYER_LABELS[layer][1]}</span>
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="tools-toggle"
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
        <div className="view-buttons" hidden={toolsHidden}>
          {showAnatomy ? (
            <button type="button" onClick={showWholeBody}>
              Koko keho
            </button>
          ) : (
            <>
              <button type="button" onClick={() => setResetKey((key) => key + 1)}>
                Palauta näkymä
              </button>
              <button type="button" onClick={() => setDancing(!dancing)}>
                {dancing ? 'Lopeta tanssi' : 'Luurankotanssi'}
              </button>
              {dancing && (
                <select
                  className="dance-style"
                  aria-label="Tanssityyli"
                  value={danceStyle}
                  onChange={(event) => setDanceStyle(event.target.value as DanceStyle)}
                >
                  {(Object.keys(DANCE_STYLES) as DanceStyle[]).map((style) => (
                    <option key={style} value={style}>
                      {DANCE_STYLES[style].label}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>
      </div>
      <aside className="panel" ref={panelRef} data-sheet={sheet}>
        <p className="visually-hidden" role="status">
          {statusText(selection, painSources)}
        </p>
        <SheetHandle state={sheet} onChange={setSheet} />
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
                onBack={() => select({ kind: 'pain', pain })}
                onSelectMuscle={selectMuscle}
                onSelectStructure={selectStructure}
              />
            )}
            <Disclaimer />
          </>
        )}
        {(selectedMuscle || selectedStructure || selectedPart) && history.length > 0 && (
          <button type="button" onClick={goBack}>
            ← {backLabel(history.at(-1)!)}
          </button>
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
        {!selection && (
          <p className="empty-state">
            {showAnatomy ? 'Klikkaa kohtaa, johon sattuu.' : 'Valitse kehon osa, jota haluat tutkia.'}
          </p>
        )}
        <SourcesDialog />
      </aside>
      <FirstVisitNotice />
    </main>
  )
}

export default App
