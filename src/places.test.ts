import { describe, expect, it } from 'vitest'
import { findPlaces } from './places'
import { REGION_NAMES } from './viewer/regions'

const first = (query: string) => findPlaces(query)[0]

describe('findPlaces', () => {
  it('finds every region by its own name', () => {
    for (const [region, name] of Object.entries(REGION_NAMES)) expect([name, first(name)?.region]).toEqual([name, region])
  })

  it.each([
    ['polveen sattuu', 'knee'],
    ['kipu polven takana', 'popliteal'],
    ['polvitaipeessa kiristää', 'popliteal'],
    ['pohkeessa kramppi', 'calf'],
    ['jalkapohjaan koskee', 'sole'],
    ['säären takaosa', 'calf'],
    ['alaselässä jomottaa', 'lower_back'],
    ['hartiat jumissa', 'upper_back'],
    ['niskaa särkee', 'neck'],
    ['ranteeseen sattuu', 'wrist'],
    ['takareidessä', 'thigh_back'],
    ['varpaissa', 'toes'],
  ])('understands "%s"', (query, region) => {
    expect(first(query)?.region).toBe(region)
  })

  it('takes the side from the sentence', () => {
    expect(first('vasemman polven takana sattuu')).toEqual({ area: 'knee', region: 'popliteal', side: 'left', label: 'Polvitaive, vasen' })
    expect(first('oikeassa ranteessa')?.side).toBe('right')
    expect(first('polvi')?.side).toBeUndefined()
  })

  it('gives no side to areas on the midline', () => {
    expect(first('vasen alaselkä')).toMatchObject({ region: 'lower_back', side: undefined, label: 'Alaselkä' })
  })

  it('finds a word that is still being written', () => {
    expect(first('pol')?.area).toBe('knee')
    expect(first('sel')?.area).toBe('back')
  })

  it('finds nothing in other words', () => {
    expect(findPlaces('gastrocnemius')).toEqual([])
    expect(findPlaces('')).toEqual([])
    expect(findPlaces('vasen')).toEqual([])
  })
})
