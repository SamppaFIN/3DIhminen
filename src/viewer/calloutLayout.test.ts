import { describe, expect, it } from 'vitest'
import { placeCallouts } from './calloutLayout'

const rect = { left: 0, top: 0, right: 400, bottom: 200 }
const point = (id: string, x: number, y: number) => ({ id, x, y })

describe('placeCallouts', () => {
  it('puts each label on the side its point is on, level with it', () => {
    const placed = placeCallouts([point('a', 100, 50), point('b', 300, 120)], rect, 40)
    expect(placed.map((p) => [p.id, p.side, p.labelY])).toEqual([['a', 'left', 50], ['b', 'right', 120]])
  })

  it('keeps the labels of one side apart, in the order of their points and inside the area', () => {
    const placed = placeCallouts([point('low', 90, 199), point('high', 100, 190), point('mid', 80, 195)], rect, 40)
    expect(placed.map((p) => p.id)).toEqual(['high', 'mid', 'low'])
    expect(placed.map((p) => p.labelY)).toEqual([100, 140, 180])
  })

  it('moves the points nearest the middle to the other side when one is full', () => {
    const placed = placeCallouts([point('a', 10, 20), point('b', 20, 60), point('c', 190, 100)], rect, 40, 2)
    expect(placed.map((p) => [p.id, p.side])).toEqual([['a', 'left'], ['b', 'left'], ['c', 'right']])
  })

  it('leaves out the least important labels when there is no room', () => {
    const points = Array.from({ length: 6 }, (_, i) => point(`${i}`, i % 2 ? 300 : 100, 100))
    expect(placeCallouts(points, rect, 40, 1).map((p) => p.id).sort()).toEqual(['0', '1'])
    expect(placeCallouts(points, { ...rect, bottom: 20 }, 40)).toEqual([])
  })
})
