import { BoxGeometry, Group, Mesh, PerspectiveCamera } from 'three'
import { describe, expect, it } from 'vitest'
import { pickLayerPart, pickSurface } from './picking'

// A unit box straight ahead of the camera. On a 400 × 400 px canvas its front face
// spans about 48 px either side of the centre (200, 200).
function setup() {
  const camera = new PerspectiveCamera(50, 1, 0.1, 100)
  camera.position.set(0, 0, 5)
  camera.lookAt(0, 0, 0)
  camera.updateMatrixWorld()
  const box = new Mesh(new BoxGeometry())
  const root = new Group().add(box)
  root.updateMatrixWorld(true)
  return { camera, root, box, size: { width: 400, height: 400 } }
}

// A vessel part (a group, as in the models) in front of the box, covering its middle.
function addVessel(root: Group) {
  const part = new Group().add(new Mesh(new BoxGeometry(0.2, 2, 0.2)))
  part.userData.name = 'Femoral artery.r'
  part.position.z = 1
  const vessels = new Group().add(part)
  vessels.userData.name = 'Vessels'
  root.add(vessels)
  root.updateMatrixWorld(true)
  return part
}

describe('pickSurface', () => {
  it('hits the surface under the pointer', () => {
    const { camera, root, box, size } = setup()
    expect(pickSurface(camera, root, { x: 200, y: 200 }, size)?.object).toBe(box)
  })

  it('snaps a near miss to the nearest surface', () => {
    const { camera, root, box, size } = setup()
    expect(pickSurface(camera, root, { x: 258, y: 200 }, size)?.object).toBe(box)
  })

  it('goes through vessels to the surface behind them', () => {
    const { camera, root, box, size } = setup()
    const vessel = new Mesh(new BoxGeometry(0.2, 2, 0.2))
    vessel.position.z = 1
    const vessels = new Group().add(vessel)
    vessels.userData.name = 'Vessels'
    root.add(vessels)
    root.updateMatrixWorld(true)
    expect(pickSurface(camera, root, { x: 200, y: 200 }, size)?.object).toBe(box)
  })

  it('returns nothing when the pointer is far from any surface', () => {
    const { camera, root, size } = setup()
    expect(pickSurface(camera, root, { x: 270, y: 200 }, size)).toBeUndefined()
  })
})

describe('pickLayerPart', () => {
  it('names the vessel part under the pointer', () => {
    const { camera, root, size } = setup()
    addVessel(root)
    expect(pickLayerPart(camera, root, { x: 200, y: 200 }, size)).toBe('Femoral artery.r')
  })

  it('returns nothing when something else is in front', () => {
    const { camera, root, size } = setup()
    addVessel(root).position.z = -1
    root.updateMatrixWorld(true)
    expect(pickLayerPart(camera, root, { x: 200, y: 200 }, size)).toBeUndefined()
  })

  it('ignores hidden vessels (three.js layer 1)', () => {
    const { camera, root, size } = setup()
    addVessel(root).traverse((object) => object.layers.set(1))
    expect(pickLayerPart(camera, root, { x: 200, y: 200 }, size)).toBeUndefined()
  })
})
