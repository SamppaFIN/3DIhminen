import type { Vessel } from './data/vessels'
import { SourceList } from './SourceList'

// A vessel's info: its names and their sources. The sources name the vessels but do not describe them.
export function VesselInfo({ vessel }: { vessel: Vessel }) {
  return (
    <>
      <h2 className="muscle-name" tabIndex={-1} data-autofocus>
        {vessel.name.fi}
      </h2>
      {vessel.name.la && (
        <p className="latin-name" lang="la">
          {vessel.name.la}
        </p>
      )}
      <p className="empty-state">Tälle suonelle ei vielä ole lähteistettyä kuvausta.</p>
      <SourceList ids={vessel.sources} />
    </>
  )
}
