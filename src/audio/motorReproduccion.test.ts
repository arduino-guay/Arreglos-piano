import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ScoreModel } from '../modelo/tipos'

const iniciarPiano = vi.fn()
const detenerPiano = vi.fn()
const liberarPiano = vi.fn()
const estadoPiano = vi.hoisted(() => ({ ready: Promise.resolve() as Promise<void> }))

vi.mock('smplr', () => ({
  SplendidGrandPiano: vi.fn(() => ({
    ready: estadoPiano.ready,
    start: iniciarPiano,
    stop: detenerPiano,
    dispose: liberarPiano,
  })),
}))

class ContextoAudioFalso {
  static ultimo: ContextoAudioFalso | null = null
  currentTime = 0
  state = 'running'
  destination = {}
  resume = vi.fn(async () => undefined)
  close = vi.fn(async () => undefined)

  constructor() {
    ContextoAudioFalso.ultimo = this
  }
}

import { MotorReproduccion } from './motorReproduccion'

const partitura: ScoreModel = {
  title: 'Prueba de audio',
  tempoBpm: 120,
  measures: [
    {
      number: 1,
      timeSignature: [4, 4],
      keySignature: 'C',
      events: [
        {
          id: 'n1',
          midi: 60,
          pitchName: 'C4',
          startBeat: 0,
          durationBeats: 4,
          voice: 1,
          hand: 'right',
        },
      ],
    },
    {
      number: 2,
      timeSignature: [4, 4],
      keySignature: 'C',
      events: [
        {
          id: 'n2',
          midi: 62,
          pitchName: 'D4',
          startBeat: 0,
          durationBeats: 2,
          voice: 1,
          hand: 'right',
        },
        {
          id: 'n3',
          midi: 64,
          pitchName: 'E4',
          startBeat: 2,
          durationBeats: 2,
          voice: 1,
          hand: 'right',
        },
      ],
    },
  ],
}

describe('MotorReproduccion', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('AudioContext', ContextoAudioFalso)
    iniciarPiano.mockClear()
    detenerPiano.mockClear()
    liberarPiano.mockClear()
    estadoPiano.ready = Promise.resolve()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('programa las notas con tiempos y duraciones escalados por la velocidad sin cambiar el MIDI', async () => {
    const motor = new MotorReproduccion()
    await motor.reproducir(partitura, 0.5)

    expect(iniciarPiano).toHaveBeenCalledTimes(3)
    expect(iniciarPiano.mock.calls.map(([evento]) => evento.note)).toEqual([60, 62, 64])
    expect(iniciarPiano.mock.calls[0][0]).toMatchObject({ duration: 4 })
    expect(iniciarPiano.mock.calls[1][0].time).toBeCloseTo(4.05, 6)
    expect(iniciarPiano.mock.calls[1][0].duration).toBeCloseTo(2, 6)
    expect(motor.estaReproduciendo()).toBe(true)
  })

  it('pausa guardando la posición musical y al reanudar omite las notas ya iniciadas', async () => {
    const alTerminar = vi.fn()
    const motor = new MotorReproduccion(alTerminar)
    await motor.reproducir(partitura, 1)
    expect(iniciarPiano).toHaveBeenCalledTimes(3)

    const contexto = ContextoAudioFalso.ultimo!
    contexto.currentTime = 2.5
    motor.pausar(partitura)
    expect(motor.estaReproduciendo()).toBe(false)
    expect(detenerPiano).toHaveBeenCalled()
    iniciarPiano.mockClear()

    contexto.currentTime = 10
    await motor.reproducir(partitura, 1)

    expect(iniciarPiano).toHaveBeenCalledTimes(1)
    expect(iniciarPiano.mock.calls[0][0].note).toBe(64)
    expect(iniciarPiano.mock.calls[0][0].time).toBeCloseTo(10.6, 6)
    expect(iniciarPiano.mock.calls[0][0].duration).toBeCloseTo(1, 6)

    vi.advanceTimersByTime(1550)
    expect(motor.estaReproduciendo()).toBe(false)
    expect(alTerminar).toHaveBeenCalledTimes(1)
  })

  it('sitúa la reproducción en un pulso y reanuda desde ahí', async () => {
    const motor = new MotorReproduccion()
    await motor.moverA(partitura, 4)
    expect(motor.obtenerPosicionBeats(partitura)).toBe(4)
    expect(motor.estaReproduciendo()).toBe(false)

    await motor.reproducir(partitura, 1)
    expect(iniciarPiano.mock.calls.map(([evento]) => evento.note)).toEqual([62, 64])
    expect(iniciarPiano.mock.calls[0][0].time).toBeCloseTo(0.05, 6)
  })

  it('al mover la reproducción en marcha reinicia desde la nueva posición', async () => {
    const motor = new MotorReproduccion()
    await motor.reproducir(partitura, 1)
    iniciarPiano.mockClear()
    const contexto = ContextoAudioFalso.ultimo!
    contexto.currentTime = 1

    await motor.moverA(partitura, 4)

    expect(motor.estaReproduciendo()).toBe(true)
    expect(motor.obtenerPosicionBeats(partitura)).toBeCloseTo(4, 6)
    expect(iniciarPiano.mock.calls.map(([evento]) => evento.note)).toEqual([62, 64])
    motor.dispose()
  })

  it('cancela el inicio si se detiene durante la carga del piano', async () => {
    let resolverCarga: () => void = () => {}
    estadoPiano.ready = new Promise<void>((resolver) => {
      resolverCarga = resolver
    })

    const motor = new MotorReproduccion()
    const reproduccion = motor.reproducir(partitura, 1)
    motor.detener()
    resolverCarga()
    await reproduccion

    expect(iniciarPiano).not.toHaveBeenCalled()
    expect(motor.estaReproduciendo()).toBe(false)
  })

  it('cambia la velocidad en caliente manteniendo las alturas MIDI', async () => {
    const motor = new MotorReproduccion()
    await motor.reproducir(partitura, 1)
    const contexto = ContextoAudioFalso.ultimo!
    contexto.currentTime = 1
    iniciarPiano.mockClear()

    await motor.cambiarVelocidad(partitura, 0.5)

    expect(iniciarPiano.mock.calls.map(([evento]) => evento.note)).toEqual([62, 64])
    expect(iniciarPiano.mock.calls[0][0].duration).toBeCloseTo(2, 6)
    expect(motor.estaReproduciendo()).toBe(true)
    motor.dispose()
    expect(liberarPiano).toHaveBeenCalled()
  })
})
