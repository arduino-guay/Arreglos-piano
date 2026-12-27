import { describe, expect, it } from 'vitest'
import {
  detectarAcorde,
  distanciaSemitonos,
  nombreNotaDesdeMidi,
  normalizarSimboloAcorde,
  obtenerAcordeTonal,
  obtenerAcordesDiatonicos,
  obtenerAlteracionesTonalidad,
  obtenerEscalaTonalidad,
  transponerNota,
} from './analisisTonal'

describe('analisisTonal', () => {
  it('lee alteraciones y escalas diatónicas con tonal', () => {
    expect(obtenerAlteracionesTonalidad('C')).toBe(0)
    expect(obtenerAlteracionesTonalidad('Bb')).toBe(-2)
    expect(obtenerAlteracionesTonalidad('F#m')).toBe(3)
    expect(obtenerEscalaTonalidad('C')).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B'])
    expect(obtenerEscalaTonalidad('Am')).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G'])
  })

  it('obtiene tríadas diatónicas en mayor y menor natural', () => {
    expect(obtenerAcordesDiatonicos('C')).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim'])
    expect(obtenerAcordesDiatonicos('Am')).toEqual(['Am', 'Bdim', 'C', 'Dm', 'Em', 'F', 'G'])
    expect(obtenerAcordesDiatonicos('no-es-tonalidad')).toEqual([])
  })

  it('detecta acordes y valida que tengan notas', () => {
    const simbolo = detectarAcorde([60, 64, 67])
    expect(simbolo).not.toBeNull()
    const acorde = obtenerAcordeTonal(simbolo ?? '')
    expect(acorde?.notas).toEqual(expect.arrayContaining(['C', 'E', 'G']))
    expect(obtenerAcordeTonal('no-es-acorde')).toBeNull()
  })

  it('gestiona enarmonía según la armadura y transposición con tonal', () => {
    expect(nombreNotaDesdeMidi(61, 'D')).toBe('C#4')
    expect(nombreNotaDesdeMidi(61, 'F')).toBe('Db4')
    expect(nombreNotaDesdeMidi(70, 'Bb')).toBe('Bb4')
    expect(transponerNota('C4', 'P5')).toBe('G4')
    expect(distanciaSemitonos('C4', 'G4')).toBe(7)
  })

  it('normaliza cifrados escritos a mano y rechaza los no reconocidos', () => {
    expect(normalizarSimboloAcorde(' am ')).toBe('Am')
    expect(normalizarSimboloAcorde('G7')).toBe('G7')
    expect(normalizarSimboloAcorde('H')).toBeNull()
    expect(normalizarSimboloAcorde('   ')).toBeNull()
  })
})
