import { useEffect, useRef } from 'react'
import { Disclaimer } from './Disclaimer'

const STORAGE_KEY = 'lihastohtori.notice-seen'

function hasSeenNotice(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

function rememberNoticeSeen(): void {
  try {
    localStorage.setItem(STORAGE_KEY, '1')
  } catch {
    // Storage unavailable: the notice is shown again on the next visit.
  }
}

export function FirstVisitNotice() {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open && !hasSeenNotice()) dialog.showModal()
  }, [])

  return (
    <dialog ref={ref} className="notice" aria-labelledby="notice-title" onClose={rememberNoticeSeen}>
      <h2 id="notice-title">Mistä kipu voi tulla?</h2>
      <p>
        Napauta mallista kohtaa, johon sattuu, tai kerro se omin sanoin. Lihastohtori näyttää lihakset,
        jotka voivat liittyä kipuun siinä kohdassa.
      </p>
      <p>
        Vedä syvyysliukua tai zoomaa aivan lähelle, niin päällimmäinen kerros kuoriutuu pois ja alta
        paljastuvat syvemmät lihakset, jänteet ja kalvot.
      </p>
      <Disclaimer />
      <form method="dialog">
        <button autoFocus className="primary">Aloita</button>
      </form>
    </dialog>
  )
}
