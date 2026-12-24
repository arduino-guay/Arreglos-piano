import { TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'
import type { Hand, Measure, NoteEvent, ScoreModel } from '../modelo/tipos'

const DECIMALES_CLAVE_POSICION = 6

/** Grupo de eventos que comparten mano y voz. */
export interface GrupoManoVoz {
  hand: Hand
  voice: number
  eventos: NoteEvent[]
}

/** Grupo de eventos que comparten mano e inicio de pulso. */
export interface GrupoInicio {
  inicio: number
  eventos: NoteEvent[]
}

/**
 * Genera una clave estable para agrupar por posición de inicio.
 * @param startBeat Inicio dentro del compás en negras.
 * @returns Clave decimal normalizada.
 */
export function clavePosicion(startBeat: number): string {
  return startBeat.toFixed(DECIMALES_CLAVE_POSICION)
}

/**
 * Genera la clave de agrupación de una mano y una voz.
 * @param hand Mano musical.
 * @param voice Número de voz.
 * @returns Clave compuesta.
 */
export function claveManoVoz(hand: Hand, voice: number): string {
  return `${hand}:${voice}`
}

/**
 * Copia superficialmente un evento para no mutar el modelo de entrada.
 * @param evento Evento original.
 * @returns Copia del evento.
 */
export function clonarEvento(evento: NoteEvent): NoteEvent {
  return { ...evento }
}

/**
 * Copia un compás completo, incluidos eventos y acordes.
 * @param compas Compás original.
 * @returns Copia independiente del compás.
 */
export function clonarCompas(compas: Measure): Measure {
  return {
    ...compas,
    timeSignature: [...compas.timeSignature] as [number, number],
    ...(compas.chords ? { chords: compas.chords.map((acorde) => ({ ...acorde })) } : {}),
    events: compas.events.map(clonarEvento),
  }
}

/**
 * Copia profunda de la partitura para que las reglas puras no muten la original.
 * @param score Partitura original.
 * @returns Copia independiente.
 */
export function clonarPartitura(score: ScoreModel): ScoreModel {
  return { ...score, measures: score.measures.map(clonarCompas) }
}

/**
 * Agrupa eventos por pareja mano/voz conservando el orden de aparición.
 * @param eventos Eventos del compás.
 * @returns Lista de grupos con su mano y voz.
 */
export function agruparPorManoYVoz(eventos: NoteEvent[]): GrupoManoVoz[] {
  const mapa = new Map<string, GrupoManoVoz>()
  for (const evento of eventos) {
    const clave = claveManoVoz(evento.hand, evento.voice)
    const grupo = mapa.get(clave)
    if (grupo) grupo.eventos.push(evento)
    else mapa.set(clave, { hand: evento.hand, voice: evento.voice, eventos: [evento] })
  }
  return Array.from(mapa.values())
}

/**
 * Agrupa eventos por su posición de inicio redondeada dentro del compás.
 * @param eventos Eventos de una misma mano/voz.
 * @returns Grupos ordenados por inicio y altura.
 */
export function agruparPorInicio(eventos: NoteEvent[]): GrupoInicio[] {
  const mapa = new Map<string, GrupoInicio>()
  for (const evento of eventos) {
    const clave = clavePosicion(evento.startBeat)
    const grupo = mapa.get(clave)
    if (grupo) grupo.eventos.push(evento)
    else mapa.set(clave, { inicio: evento.startBeat, eventos: [evento] })
  }
  return Array.from(mapa.values())
    .map((grupo) => ({
      ...grupo,
      eventos: [...grupo.eventos].sort((a, b) => a.midi - b.midi),
    }))
    .sort((a, b) => a.inicio - b.inicio)
}

/**
 * Compara dos posiciones o duraciones con la tolerancia métrica del proyecto.
 * @param a Primer valor.
 * @param b Segundo valor.
 * @returns `true` si son equivalentes.
 */
export function sonIguales(a: number, b: number): boolean {
  return Math.abs(a - b) <= TOLERANCIA_METRICA_BEATS
}

/**
 * Redondea un valor al múltiplo más cercano de un paso.
 * @param valor Valor a redondear.
 * @param paso Tamaño del paso; si es 0 devuelve el valor sin cambios.
 * @returns Valor redondeado.
 */
export function redondearA(valor: number, paso: number): number {
  if (paso <= 0) return valor
  return Math.round(valor / paso) * paso
}
