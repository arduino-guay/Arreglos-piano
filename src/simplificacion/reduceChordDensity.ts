import type { Hand, Measure, NoteEvent, ScoreModel } from '../modelo/tipos'
import { clavePosicion, clonarCompas } from './utilidades'

/** Opciones para limitar la cantidad de notas simultáneas por mano. */
export interface OpcionesDensidadAcordes {
  /** Máximo de notas simultáneas en la mano derecha (`0` sin límite). */
  maxNotasManoDerecha: number
  /** Máximo de notas simultáneas en la mano izquierda (`0` sin límite). */
  maxNotasManoIzquierda: number
}

export const OPCIONES_DENSIDAD_ACORDES_DEFECTO: OpcionesDensidadAcordes = {
  maxNotasManoDerecha: 0,
  maxNotasManoIzquierda: 0,
}

interface GrupoSimultaneo {
  mano: Hand
  eventos: NoteEvent[]
}

/**
 * Determina si un evento debe conservarse antes que otro dentro de un grupo simultáneo.
 * La melodía tiene prioridad absoluta; en la derecha se prefieren las notas agudas
 * y en la izquierda las graves (bajo).
 * @param mano Mano del grupo.
 * @param a Primer evento.
 * @param b Segundo evento.
 * @returns Valor negativo si `a` tiene mayor prioridad que `b`.
 */
function compararPrioridad(mano: Hand, a: NoteEvent, b: NoteEvent): number {
  const prioridadMelodia =
    Number(Boolean(b.isMelody)) - Number(Boolean(a.isMelody))
  if (prioridadMelodia !== 0) return prioridadMelodia
  if (mano === 'right') {
    if (a.midi !== b.midi) return b.midi - a.midi
  } else if (a.midi !== b.midi) {
    return a.midi - b.midi
  }
  return a.id.localeCompare(b.id)
}

/**
 * Agrupa los eventos métricos de un compás por mano e inicio simultáneo.
 * @param compas Compás analizado.
 * @returns Mapa de grupos sincrónicos.
 */
function agruparSimultaneos(compas: Measure): Map<string, GrupoSimultaneo> {
  const grupos = new Map<string, GrupoSimultaneo>()
  for (const evento of compas.events) {
    if (evento.isGraceNote) continue
    const clave = `${evento.hand}:${clavePosicion(evento.startBeat)}`
    const grupo = grupos.get(clave)
    if (grupo) grupo.eventos.push(evento)
    else grupos.set(clave, { mano: evento.hand, eventos: [evento] })
  }
  return grupos
}

/**
 * Aplica la reducción de densidad a un compás limitando las notas simultáneas
 * de cada mano; conserva las duraciones y no genera solapamientos.
 * @param compas Compás original.
 * @param opciones Límites por mano.
 * @returns Copia del compás con las notas sobrantes eliminadas.
 */
function reducirCompas(compas: Measure, opciones: OpcionesDensidadAcordes): Measure {
  const copia = clonarCompas(compas)
  const eliminados = new Set<string>()

  for (const grupo of agruparSimultaneos(copia).values()) {
    const limite =
      grupo.mano === 'right'
        ? opciones.maxNotasManoDerecha
        : opciones.maxNotasManoIzquierda
    if (limite <= 0 || grupo.eventos.length <= limite) continue
    const ordenados = [...grupo.eventos].sort((a, b) => compararPrioridad(grupo.mano, a, b))
    const conservados = new Set(ordenados.slice(0, limite).map((evento) => evento.id))
    for (const evento of grupo.eventos) {
      if (!conservados.has(evento.id)) eliminados.add(evento.id)
    }
  }

  copia.events = copia.events
    .filter((evento) => !eliminados.has(evento.id))
    .map((evento) => ({ ...evento }))
  return copia
}

/**
 * Regla pura que reduce la densidad de acordes eliminando notas simultáneas
 * sobrantes por mano y protegiendo la melodía marcada por `tagMelody`.
 * @param score Partitura original.
 * @param opciones Parciales de límites por mano.
 * @returns Copia de la partitura con los acordes reducidos.
 */
export function reduceChordDensity(
  score: ScoreModel,
  opciones: Partial<OpcionesDensidadAcordes> = {},
): ScoreModel {
  const opcionesCompletas: OpcionesDensidadAcordes = {
    ...OPCIONES_DENSIDAD_ACORDES_DEFECTO,
    ...opciones,
  }
  return {
    ...score,
    measures: score.measures.map((compas) => reducirCompas(compas, opcionesCompletas)),
  }
}
