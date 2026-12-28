import { describe, expect, it } from 'vitest'
import { factorVolumenMano } from './balanceManos'


describe('factorVolumenMano', () => {
  it('deja ambas manos al volumen nominal en el centro', () => {
    expect(factorVolumenMano('left', 0)).toBe(1)
    expect(factorVolumenMano('right', 0)).toBe(1)
  })

  it('atenúa la mano contraria al lado elegido', () => {
    expect(factorVolumenMano('left', 60)).toBeCloseTo(0.4, 6)
    expect(factorVolumenMano('right', 60)).toBe(1)
    expect(factorVolumenMano('right', -60)).toBeCloseTo(0.4, 6)
    expect(factorVolumenMano('left', -60)).toBe(1)
  })

  it('silencia la mano contraria en los extremos y acota valores fuera de rango', () => {
    expect(factorVolumenMano('left', -100)).toBe(1)
    expect(factorVolumenMano('right', -100)).toBe(0)
    expect(factorVolumenMano('left', 100)).toBe(0)
    expect(factorVolumenMano('right', 100)).toBe(1)
    expect(factorVolumenMano('left', -500)).toBe(1)
    expect(factorVolumenMano('right', -500)).toBe(0)
    expect(factorVolumenMano('left', 500)).toBe(0)
    expect(factorVolumenMano('right', 500)).toBe(1)
  })
})
