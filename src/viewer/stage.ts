// The part of the canvas covered by the panel and the controls (pixels from each edge). The canvas
// fills the whole window; the camera centres the model in what is left free (StageOffset.tsx).
export type Inset = { left: number; right: number; top: number; bottom: number }

export const NO_INSET: Inset = { left: 0, right: 0, top: 0, bottom: 0 }

// The free part as a share of the canvas; never so small that the camera would fly off.
// labels: room to leave for the name labels beside the model.
export function freeShare({ left, right, top, bottom }: Inset, { clientWidth: width, clientHeight: height }: HTMLElement, labels = 0): { x: number; y: number } {
  return { x: Math.max(0.3, 1 - (left + right + labels) / width), y: Math.max(0.3, 1 - (top + bottom) / height) }
}
