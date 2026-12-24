import { describe, expect, it } from 'vitest'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { compas, nota, partitura } from './ayudantesPrueba'
import { constrainHandRange } from './constrainHandRange'

describe('constrainHandRange', () => {
  it('reduce la apertura de un acorde acercando las notas interiores por octavas', () => {
    const score = partitura(
      compas([
        nota({ id: 'l1', midi: 36, pitchName: 'C2', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
        nota({ id: 'l2', midi: 60, pitchName: 'C4', startBeat: 0, durationBeats: 4, hand: 'left', voice: 2 }),
      ]),
    )
    const resultado = constrainHandRange(score, {
      extensionMaximaManoIzquierdaSemitonos: 12,
    })
    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(izquierda.map((evento) => evento.midi)).toEqual([36, 48])
    expect(izquierda[1]).toMatchObject({ midi: 48, pitchName: 'C3' })
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('ajusta la tesitura y reduce saltos grandes entre eventos de la izquierda', () => {
    const score = partitura(
      compas([
        nota({ id: 'l1', midi: 36, pitchName: 'C2', startBeat: 0, durationBeats: 2, hand: 'left', voice: 2 }),
        nota({ id: 'l2', midi: 64, pitchName: 'E4', startBeat: 2, durationBeats: 2, hand: 'left', voice: 2 }),
      ]),
    )
    const resultado = constrainHandRange(score, {
      ambitoManoIzquierda: [36, 55],
      saltoMaximoManoIzquierdaSemitonos: 12,
    })
    const izquierda = resultado.measures[0].events.filter((evento) => evento.hand === 'left')
    expect(izquierda[0].midi).toBe(36)
    expect(izquierda[1].midi).toBe(40)
    expect(Math.abs(izquierda[1].midi - izquierda[0].midi)).toBeLessThanOrEqual(12)
  })

  it('protege la melodía de la mano derecha al reducir aperturas', () => {
    const score = partitura(
      compas([
        nota({ id: 'mel', midi: 84, pitchName: 'C6', startBeat: 0, durationBeats: 4, isMelody: true }),
        nota({ id: 'r2', midi: 60, pitchName: 'C4', startBeat: 0, durationBeats: 4, voice: 2 }),
      ]),
    )
    const resultado = constrainHandRange(score, {
      extensionMaximaManoDerechaSemitonos: 12,
      respetarMelodia: true,
    })
    const melodía = resultado.measures[0].events.find((evento) => evento.id === 'mel')
    const apoyo = resultado.measures[0].events.find((evento) => evento.id === 'r2')
    expect(melodía?.midi).toBe(84)
    expect(apoyo?.midi).toBe(72)
  })
})
