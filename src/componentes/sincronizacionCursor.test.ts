import { describe, expect, it } from 'vitest'
import {
  buscarIndicePaso,
  calcularPasosDelCursor,
  convertirTimestampABeats,
  type IteradorPasosCursor,
} from './sincronizacionCursor'

/** Iterador falso que reproduce los pasos de un cursor de OSMD. */
function crearIteradorFalso(pasosEnBeats: readonly number[], indiceInicial = 0): IteradorPasosCursor {
  let indice = indiceInicial
  return {
    get EndReached() {
      return indice >= pasosEnBeats.length
    },
    get CurrentSourceTimestamp() {
      const beat = pasosEnBeats[Math.min(indice, pasosEnBeats.length - 1)] ?? 0
      return { RealValue: beat / 4 }
    },
    moveToNextVisibleVoiceEntry() {
      indice += 1
    },
    clone() {
      return crearIteradorFalso(pasosEnBeats, indice)
    },
  }
}

describe('sincronizacionCursor', () => {
  it('convierte redondas de OSMD a negras', () => {
    expect(convertirTimestampABeats(0.25)).toBe(1)
    expect(convertirTimestampABeats(1)).toBe(4)
  })

  it('calcula todos los pasos del cursor sin modificar el iterador original', () => {
    const iterador = crearIteradorFalso([0, 2, 3, 4, 8])
    const pasos = calcularPasosDelCursor(iterador)

    expect(pasos).toEqual([0, 2, 3, 4, 8])
    expect(iterador.CurrentSourceTimestamp.RealValue).toBe(0)
    expect(calcularPasosDelCursor(crearIteradorFalso([]))).toEqual([])
  })

  it('mantiene el cursor en la nota actual hasta que empieza la siguiente', () => {
    const pasos = [0, 2, 3, 4, 8]

    expect(buscarIndicePaso(pasos, 0)).toBe(0)
    expect(buscarIndicePaso(pasos, 1.99)).toBe(0)
    expect(buscarIndicePaso(pasos, 2)).toBe(1)
    expect(buscarIndicePaso(pasos, 2.9)).toBe(1)
    expect(buscarIndicePaso(pasos, 3)).toBe(2)
    expect(buscarIndicePaso(pasos, 100)).toBe(4)
    expect(buscarIndicePaso([], 5)).toBe(0)
  })

  it('elige el último paso cuando varios comparten el mismo pulso', () => {
    expect(buscarIndicePaso([0, 0, 2], 0)).toBe(1)
  })
})
