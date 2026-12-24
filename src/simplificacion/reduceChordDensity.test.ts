import { describe, expect, it } from 'vitest'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { compas, nota, partitura } from './ayudantesPrueba'
import { reduceChordDensity } from './reduceChordDensity'

function crearAcordesDensos(): ReturnType<typeof partitura> {
  return partitura(
    compas([
      nota({ id: 'mel', midi: 74, pitchName: 'D5', startBeat: 0, durationBeats: 4, isMelody: true }),
      nota({ id: 'r2', midi: 64, pitchName: 'E4', startBeat: 0, durationBeats: 4, voice: 3 }),
      nota({ id: 'r3', midi: 60, pitchName: 'C4', startBeat: 0, durationBeats: 4, voice: 4 }),
      nota({ id: 'l1', midi: 43, pitchName: 'G2', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
      nota({ id: 'l2', midi: 50, pitchName: 'D3', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
      nota({ id: 'l3', midi: 59, pitchName: 'B3', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
      nota({ id: 'g1', midi: 69, pitchName: 'A4', startBeat: 1, durationBeats: 0, isGraceNote: true, voice: 3 }),
    ]),
  )
}

describe('reduceChordDensity', () => {
  it('limita notas por mano priorizando melodía, notas agudas y bajo', () => {
    const original = crearAcordesDensos()
    const resultado = reduceChordDensity(original, {
      maxNotasManoDerecha: 1,
      maxNotasManoIzquierda: 1,
    })

    const derecha = resultado.measures[0].events.filter(
      (evento) => evento.hand === 'right' && !evento.isGraceNote,
    )
    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(derecha.map((evento) => evento.pitchName)).toEqual(['D5'])
    expect(izquierda.map((evento) => evento.pitchName)).toEqual(['G2'])
    expect(resultado.measures[0].events.some((evento) => evento.isGraceNote)).toBe(true)
    expect(original.measures[0].events).toHaveLength(7)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('conserva hasta el máximo configurado', () => {
    const resultado = reduceChordDensity(crearAcordesDensos(), {
      maxNotasManoDerecha: 2,
      maxNotasManoIzquierda: 2,
    })
    const derecha = resultado.measures[0].events.filter(
      (evento) => evento.hand === 'right' && !evento.isGraceNote,
    )
    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(derecha.map((evento) => evento.pitchName)).toEqual(['D5', 'E4'])
    expect(izquierda.map((evento) => evento.pitchName)).toEqual(['G2', 'D3'])
  })
})
