import { describe, expect, it } from 'vitest'
import {
  TEMPO_DEFECTO_BPM,
  TEMPO_REPRODUCCION_MAXIMO_BPM,
  TEMPO_REPRODUCCION_MINIMO_BPM,
} from '../modelo/constantes'
import { acotarTempoReproduccion, factorVelocidadDesdeTempo } from './tiempoReproduccion'

describe('acotarTempoReproduccion', () => {
  it('mantiene los valores dentro de los límites y redondea decimales', () => {
    expect(acotarTempoReproduccion(96)).toBe(96)
    expect(acotarTempoReproduccion(72.4)).toBe(72)
    expect(acotarTempoReproduccion(72.6)).toBe(73)
  })

  it('acota los valores fuera de los límites normales', () => {
    expect(acotarTempoReproduccion(5)).toBe(TEMPO_REPRODUCCION_MINIMO_BPM)
    expect(acotarTempoReproduccion(1000)).toBe(TEMPO_REPRODUCCION_MAXIMO_BPM)
  })
})

describe('factorVelocidadDesdeTempo', () => {
  it('devuelve 1 cuando el BPM elegido coincide con el de la partitura', () => {
    expect(factorVelocidadDesdeTempo(96, 96)).toBe(1)
  })

  it('escala el factor respecto al tempo original de la partitura', () => {
    expect(factorVelocidadDesdeTempo(120, 96)).toBeCloseTo(1.25, 6)
    expect(factorVelocidadDesdeTempo(48, 96)).toBeCloseTo(0.5, 6)
  })

  it('usa el tempo por defecto si la partitura no declara uno válido', () => {
    expect(factorVelocidadDesdeTempo(TEMPO_DEFECTO_BPM, 0)).toBe(1)
  })
})
