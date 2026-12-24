import { describe, expect, it } from 'vitest'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { compas, nota, partitura } from './ayudantesPrueba'
import { collapseArpeggios } from './collapseArpeggios'

function crearArpegio(): ReturnType<typeof partitura> {
  return partitura(
    compas([
      nota({ id: 'm1', midi: 74, pitchName: 'D5', startBeat: 0, durationBeats: 4 }),
      nota({ id: 'a1', midi: 48, pitchName: 'C3', startBeat: 0, durationBeats: 0.5, hand: 'left', voice: 2 }),
      nota({ id: 'a2', midi: 52, pitchName: 'E3', startBeat: 0.5, durationBeats: 0.5, hand: 'left', voice: 2 }),
      nota({ id: 'a3', midi: 55, pitchName: 'G3', startBeat: 1, durationBeats: 0.5, hand: 'left', voice: 2 }),
      nota({ id: 'a4', midi: 60, pitchName: 'C4', startBeat: 1.5, durationBeats: 0.5, hand: 'left', voice: 2 }),
    ]),
  )
}

describe('collapseArpeggios', () => {
  it('colapsa un arpegio en acorde en bloque y conserva la duración total', () => {
    const original = crearArpegio()
    const resultado = collapseArpeggios(original, { modo: 'acorde', cantidadNotasAcorde: 2 })

    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(izquierda).toHaveLength(2)
    expect(izquierda.map((evento) => evento.midi).sort((a, b) => a - b)).toEqual([48, 55])
    expect(izquierda[0]).toMatchObject({ startBeat: 0, durationBeats: 2 })
    expect(izquierda[1]).toMatchObject({ startBeat: 0, durationBeats: 2 })
    expect(original.measures[0].events.filter((evento) => evento.hand === 'left')).toHaveLength(4)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('colapsa a la nota fundamental cuando se solicita', () => {
    const resultado = collapseArpeggios(crearArpegio(), { modo: 'fundamental' })
    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(izquierda).toHaveLength(1)
    expect(izquierda[0]).toMatchObject({ midi: 48, startBeat: 0, durationBeats: 2 })
  })

  it('respeta las secuencias marcadas como melodía', () => {
    const score = partitura(
      compas([
        nota({ id: 'm1', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 0.5, isMelody: true }),
        nota({ id: 'm2', midi: 76, pitchName: 'E5', startBeat: 0.5, durationBeats: 0.5, isMelody: true }),
        nota({ id: 'm3', midi: 79, pitchName: 'G5', startBeat: 1, durationBeats: 0.5, isMelody: true }),
      ]),
    )
    const resultado = collapseArpeggios(score, { modo: 'acorde' })
    expect(resultado.measures[0].events).toHaveLength(3)
  })
})
