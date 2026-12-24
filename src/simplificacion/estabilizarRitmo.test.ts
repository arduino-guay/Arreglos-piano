import { describe, expect, it } from 'vitest'
import { validarIntegridadMetrica } from '../validacion/validadorMetrico'
import { compas, nota, partitura } from './ayudantesPrueba'
import { estabilizarRitmo } from './estabilizarRitmo'

describe('estabilizarRitmo', () => {
  it('regulariza síncopas y semicorcheas a negras manteniendo la métrica', () => {
    const original = partitura(
      compas([
        nota({ id: 'n1', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 0.25, isMelody: true }),
        nota({ id: 'n2', midi: 74, pitchName: 'D5', startBeat: 0.25, durationBeats: 0.25 }),
        nota({ id: 'n3', midi: 76, pitchName: 'E5', startBeat: 0.5, durationBeats: 0.5 }),
        nota({ id: 'n4', midi: 79, pitchName: 'G5', startBeat: 1, durationBeats: 1 }),
        nota({ id: 'n5', midi: 81, pitchName: 'A5', startBeat: 2.5, durationBeats: 1.5, isMelody: true }),
      ]),
    )
    const resultado = estabilizarRitmo(original, {
      subdivisionBeats: 1,
      duracionMinimaBeats: 1,
      duracionesPermitidas: [1, 2, 4],
      absorberNotasBreves: true,
      respetarMelodia: true,
    })

    const eventos = resultado.measures[0].events
    expect(eventos.every((evento) => Number.isInteger(evento.startBeat))).toBe(true)
    expect(eventos.every((evento) => [1, 2, 4].includes(evento.durationBeats))).toBe(true)
    expect(eventos.every((evento) => evento.startBeat + evento.durationBeats <= 4)).toBe(true)
    expect(original.measures[0].events).toHaveLength(5)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('no acumula varias notas de melodía en la misma posición de la rejilla', () => {
    const original = partitura(
      compas(
        [
          nota({ id: 'm1', midi: 61, pitchName: 'C#4', startBeat: 0, durationBeats: 0.5, isMelody: true }),
          nota({ id: 'm2', midi: 66, pitchName: 'F#4', startBeat: 0.5, durationBeats: 0.5, isMelody: true }),
          nota({ id: 'm3', midi: 68, pitchName: 'G#4', startBeat: 1, durationBeats: 0.5, isMelody: true }),
          nota({ id: 'm4', midi: 69, pitchName: 'A4', startBeat: 1.5, durationBeats: 0.5, isMelody: true }),
          nota({ id: 'm5', midi: 68, pitchName: 'G#4', startBeat: 2, durationBeats: 0.5, isMelody: true }),
          nota({ id: 'm6', midi: 66, pitchName: 'F#4', startBeat: 2.5, durationBeats: 0.5, isMelody: true }),
        ],
        { timeSignature: [3, 4] },
      ),
    )
    const resultado = estabilizarRitmo(original, {
      subdivisionBeats: 1,
      duracionMinimaBeats: 1,
      duracionesPermitidas: [1, 2, 4],
      absorberNotasBreves: true,
      respetarMelodia: true,
    })

    const eventos = resultado.measures[0].events
    expect(eventos).toHaveLength(3)
    expect(eventos.map((evento) => evento.startBeat)).toEqual([0, 1, 2])
    expect(eventos.every((evento) => evento.durationBeats === 1)).toBe(true)
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })

  it('conserva los adornos sin alterarlos', () => {
    const score = partitura(
      compas([
        nota({ id: 'g', midi: 70, pitchName: 'Bb4', startBeat: 1, durationBeats: 0, isGraceNote: true }),
        nota({ id: 'm', midi: 72, pitchName: 'C5', startBeat: 0, durationBeats: 3 }),
      ]),
    )
    const resultado = estabilizarRitmo(score, { subdivisionBeats: 0.5, duracionMinimaBeats: 0.5 })
    expect(resultado.measures[0].events.find((evento) => evento.id === 'g')).toMatchObject({
      isGraceNote: true,
      durationBeats: 0,
    })
    expect(validarIntegridadMetrica(resultado).esValido).toBe(true)
  })
})
