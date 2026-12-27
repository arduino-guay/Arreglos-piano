import { describe, expect, it } from 'vitest'
import { compas, nota, partitura } from '../simplificacion/ayudantesPrueba'
import { transponerPartitura, transponerSeleccionCifrado } from './transponerPartitura'
import { transponerSimboloAcorde, transponerTonalidad } from './transposicionTonal'

describe('transposición de partitura', () => {
  it('transpone notas, armadura y cifrados sin mutar el original', () => {
    const compasOriginal = {
      ...compas(
        [
          nota({ id: 'n1', midi: 60, pitchName: 'C4', startBeat: 0, durationBeats: 1 }),
          nota({ id: 'n2', midi: 64, pitchName: 'E4', startBeat: 1, durationBeats: 1 }),
        ],
        { keySignature: 'C' },
      ),
      chords: [
        { symbol: 'C', startBeat: 0 },
        { symbol: 'G/B', startBeat: 2 },
      ],
    }
    const original = partitura(compasOriginal)

    const resultado = transponerPartitura(original, 2)

    expect(resultado.measures[0].keySignature).toBe('D')
    expect(resultado.measures[0].events.map((evento) => [evento.midi, evento.pitchName])).toEqual([
      [62, 'D4'],
      [66, 'F#4'],
    ])
    expect(resultado.measures[0].chords?.map((acorde) => acorde.symbol)).toEqual(['D', 'A/C#'])
    expect(original.measures[0].keySignature).toBe('C')
    expect(original.measures[0].events[0]).toMatchObject({ midi: 60, pitchName: 'C4' })
    expect(original.measures[0].chords?.map((acorde) => acorde.symbol)).toEqual(['C', 'G/B'])
  })

  it('devuelve una copia equivalente sin desplazamiento', () => {
    const original = partitura(
      compas([nota({ id: 'n1', midi: 61, pitchName: 'C#4', startBeat: 0, durationBeats: 1 })], {
        keySignature: 'D',
      }),
    )
    const resultado = transponerPartitura(original, 0)
    expect(resultado).toEqual(original)
    expect(resultado.measures[0]).not.toBe(original.measures[0])
  })

  it('escoge la armadura enarmónica con menos alteraciones', () => {
    expect(transponerTonalidad('C', 0)).toBe('C')
    expect(transponerTonalidad('C', 1)).toBe('Db')
    expect(transponerTonalidad('C', 6)).toBe('F#')
    expect(transponerTonalidad('C', -6)).toBe('Gb')
    expect(transponerTonalidad('Bb', -2)).toBe('Ab')
    expect(transponerTonalidad('F#m', -2)).toBe('Em')
    expect(transponerTonalidad('Am', 3)).toBe('Cm')
  })

  it('transpone cifrados con tónica, sufijo y bajo invertido', () => {
    expect(transponerSimboloAcorde('F/A', 2, 'G')).toBe('G/B')
    expect(transponerSimboloAcorde('Cmaj7', 2, 'D')).toBe('Dmaj7')
    expect(transponerSimboloAcorde('Bb', 2, 'C')).toBe('C')
    expect(transponerSimboloAcorde('no-es-acorde', 2, 'D')).toBe('no-es-acorde')
  })

  it('transpone la selección manual de cifrado con la armadura de cada compás', () => {
    const original = partitura(
      compas([], { keySignature: 'C', number: 1 }),
      compas([], { keySignature: 'C', number: 2 }),
    )
    const transpuesta = transponerSeleccionCifrado(original, { 0: 'Am', 1: 'G7' }, 2)
    expect(transpuesta).toEqual({ 0: 'Bm', 1: 'A7' })
    expect(transponerSeleccionCifrado(original, { 0: 'Am' }, 0)).toEqual({ 0: 'Am' })
  })
})
