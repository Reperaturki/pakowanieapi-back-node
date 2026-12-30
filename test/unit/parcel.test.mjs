import { test, expect } from 'vitest'
import { validateParcel } from '../../src/utils/packing/validateParcel'

const item = { sku: 'A', weight: 1, price: 20, dimensions: [5, 5, 5], quantity: 1 }
const quote = (changes, carrier = 'inpost-paczkomat') => validateParcel([{ ...item, ...changes }], carrier)
test('J: empty order yields no shipping label', () => {
  expect(validateParcel([], 'gls')).toEqual({ suggestedCarrier: 'Brak produktów w zamówieniu', parcelsNeeded: 0 })
})
test('J: courier fallback selects GLS', () => {
  expect(quote({}, 'unknown')).toEqual({ suggestedCarrier: 'GLS', parcelsNeeded: 1 })
})
test('J: longest dimension checked after rotation', () => {
  expect(quote({ dimensions: [1, 150, 2] }, 'dpd').parcelsNeeded).toBe(1)
  expect(quote({ dimensions: [1, 151, 2] }, 'dpd').parcelsNeeded).toBe(0)
})
test('J: mini courier checks total dimensions even if longest side fits', () => {
  expect(quote({ dimensions: [80, 40, 40] }, 'inpost-minikurier').parcelsNeeded).toBe(1)
  expect(quote({ dimensions: [80, 40, 41] }, 'inpost-minikurier').parcelsNeeded).toBe(0)
})
test('J: quantity increases parcel count at weight limit', () => {
  expect(quote({ quantity: 10 }, 'inpost-minikurier').parcelsNeeded).toBe(1)
  expect(quote({ quantity: 11 }, 'inpost-minikurier').parcelsNeeded).toBe(2)
})
test('J: reject nonpositive weight consistently for lockers and couriers', () => {
  for (const carrier of ['gls', 'inpost-paczkomat'])
    for (const weight of [0, -1]) expect(quote({ weight }, carrier).parcelsNeeded, carrier + ' ' + weight).toBe(0)
})
test('J: dimensions must be a positive triplet', () => {
  for (const dimensions of [null, [], [5, 4], [2, 1, -3]]) expect(quote({ dimensions }).parcelsNeeded).toBe(0)
})
test('J: locker size escalates for the shortest side', () => {
  for (const [short, size] of [[6, 'A'], [7, 'B'], [18, 'C']])
    expect(quote({ dimensions: [30, short, 20] }).suggestedCarrier).toBe('Paczkomaty: ' + size)
})
test('J: oversize item cannot be divided between lockers', () => {
  expect(quote({ dimensions: [63, 1, 1] }).parcelsNeeded).toBe(0)
})
test('J: multiple units can require more lockers by weight', () => {
  expect(quote({ weight: 10, quantity: 3 }).parcelsNeeded).toBe(2)
})
test('J: volume of many light items forces parcel split', () => {
  expect(quote({ dimensions: [30, 30, 30], quantity: 4 }).parcelsNeeded).toBe(2)
})
