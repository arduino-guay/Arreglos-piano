import type { Measure, NoteEvent, ScoreModel } from '../modelo/tipos'

const INDICACION_PRUEBA: [number, number] = [4, 4]

/** Datos mínimos para construir una nota de prueba. */
export interface DatosNota {
  id: string
  midi: number
  pitchName: string
  startBeat: number
  durationBeats: number
  hand?: NoteEvent['hand']
  voice?: number
  isGraceNote?: boolean
  isMelody?: boolean
}

/**
 * Crea un `NoteEvent` de prueba con valores por defecto de mano derecha y voz 1.
 * @param datos Propiedades obligatorias y opcionales de la nota.
 * @returns Evento listo para insertar en un compás de prueba.
 */
export function nota(datos: DatosNota): NoteEvent {
  return {
    hand: 'right',
    voice: 1,
    ...datos,
  }
}

/**
 * Crea un compás de prueba.
 * @param eventos Notas del compás.
 * @param opciones Número, indicación y armadura opcionales.
 * @returns Compás con la métrica indicada.
 */
export function compas(
  eventos: NoteEvent[],
  opciones: {
    number?: number
    timeSignature?: [number, number]
    keySignature?: string
  } = {},
): Measure {
  return {
    number: opciones.number ?? 1,
    timeSignature: opciones.timeSignature ?? INDICACION_PRUEBA,
    keySignature: opciones.keySignature ?? 'C',
    events: eventos,
  }
}

/**
 * Envuelve compases en un `ScoreModel` de prueba.
 * @param compases Compases en orden.
 * @returns Partitura mínima.
 */
export function partitura(...compases: Measure[]): ScoreModel {
  return { title: 'Prueba', tempoBpm: 120, measures: compases }
}
