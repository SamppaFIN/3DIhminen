import type { LayerPart } from './data/layerParts'
import { SourceList } from './SourceList'

// A vessel's, nerve's or ligament's info: its names and their sources. The sources name the parts
// but do not describe them.
export function LayerPartInfo({ part }: { part: LayerPart }) {
  return (
    <>
      <h2 className="muscle-name" tabIndex={-1} data-autofocus>
        {part.name.fi}
      </h2>
      {part.name.la && (
        <p className="latin-name" lang="la">
          {part.name.la}
        </p>
      )}
      <p className="empty-state">Tälle rakenteelle ei vielä ole lähteistettyä kuvausta.</p>
      <SourceList ids={part.sources} />
    </>
  )
}
