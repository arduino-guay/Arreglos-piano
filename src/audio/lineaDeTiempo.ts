import {
  SEGUNDOS_POR_MINUTO,
  TEMPO_DEFECTO_BPM,
  VELOCIDAD_NOTA_MIDI,
  VELOCIDAD_REPRODUCCION_DEFECTO,
} from '../modelo/constantes'
import { beatsPorCompas } from '../modelo/notas'
import type { Hand, ScoreModel } from '../modelo/tipos'

/** Nota ya convertida a segundos absolutos, lista para programar en el motor de audio. */
export interface EventoProgramado {
  midi: number
  inicioSegundos: number
  duracionSegundos: number
  velocity: number
  hand: Hand
}

/** Línea de tiempo completa de una partitura para una velocidad concreta. */
export interface LineaTiempoReproduccion {
  eventos: EventoProgramado[]
  duracionTotalBeats: number
  duracionTotalSegundos: number
}

interface EventoAbsoluto {
  midi: number
  inicioBeat: number
  duracionBeats: number
  hand: Hand
  voice: number
  tieStart: boolean
  tieStop: boolean
}

/**
 * Suma las duraciones métricas de todos los compases en pulsos de negra.
 * @param score Partitura a medir.
 * @returns Total de negras de la obra.
 */
export function calcularBeatsTotales(score: ScoreModel): number {
  return score.measures.reduce((total, compas) => total + beatsPorCompas(compas.timeSignature), 0)
}

/**
 * Calcula el pulso de negra en el que empieza un compás.
 * @param score Partitura de origen.
 * @param indiceCompas Índice del compás (0 para el primero).
 * @returns Negras acumuladas antes del compás; 0 si el índice es negativo y el total si excede la obra.
 */
export function beatsAlInicioDeCompas(score: ScoreModel, indiceCompas: number): number {
  let inicio = 0
  const limite = Math.min(indiceCompas, score.measures.length)
  for (let i = 0; i < limite; i++) {
    inicio += beatsPorCompas(score.measures[i].timeSignature)
  }
  return inicio
}

/**
 * Convierte pulsos de negra a segundos aplicando tempo y velocidad de reproducción.
 * La velocidad solo cambia el tiempo, nunca la altura de las notas.
 * @param beats Pulsos de negra.
 * @param tempoBpm Tempo base en negras por minuto.
 * @param velocidad Factor de velocidad (0.5, 0.75 o 1).
 * @returns Segundos transcurridos.
 */
export function beatsASegundos(beats: number, tempoBpm: number, velocidad: number): number {
  const tempoSeguro = tempoBpm > 0 ? tempoBpm : TEMPO_DEFECTO_BPM
  const velocidadSegura = velocidad > 0 ? velocidad : VELOCIDAD_REPRODUCCION_DEFECTO
  return (beats * SEGUNDOS_POR_MINUTO) / (tempoSeguro * velocidadSegura)
}

/**
 * Convierte segundos transcurridos a pulsos de negra (inversa de `beatsASegundos`).
 * @param segundos Tiempo en segundos.
 * @param tempoBpm Tempo base en negras por minuto.
 * @param velocidad Factor de velocidad.
 * @returns Pulsos de negra equivalentes.
 */
export function segundosABeats(segundos: number, tempoBpm: number, velocidad: number): number {
  const tempoSeguro = tempoBpm > 0 ? tempoBpm : TEMPO_DEFECTO_BPM
  const velocidadSegura = velocidad > 0 ? velocidad : VELOCIDAD_REPRODUCCION_DEFECTO
  return (segundos * tempoSeguro * velocidadSegura) / SEGUNDOS_POR_MINUTO
}

/**
 * Aplana una partitura a eventos con posición absoluta y fusiona las ligaduras de prolongación.
 * @param score Partitura de origen.
 * @returns Eventos ordenados por inicio absoluto en negras.
 */
function aplanarYFusionarLigaduras(score: ScoreModel): EventoAbsoluto[] {
  const eventos: EventoAbsoluto[] = []
  let inicioCompas = 0

  for (const compas of score.measures) {
    for (const evento of compas.events) {
      if (evento.isGraceNote) continue
      eventos.push({
        midi: evento.midi,
        inicioBeat: inicioCompas + evento.startBeat,
        duracionBeats: evento.durationBeats,
        hand: evento.hand,
        voice: evento.voice,
        tieStart: Boolean(evento.tieStart),
        tieStop: Boolean(evento.tieStop),
      })
    }
    inicioCompas += beatsPorCompas(compas.timeSignature)
  }

  eventos.sort(
    (a, b) =>
      a.inicioBeat - b.inicioBeat ||
      a.midi - b.midi ||
      a.voice - b.voice ||
      a.hand.localeCompare(b.hand),
  )

  // Las ligaduras convierten dos notas escritas en una sola nota sonora continua.
  const resultado: EventoAbsoluto[] = []
  const abiertas = new Map<string, EventoAbsoluto>()

  for (const evento of eventos) {
    const clave = `${evento.hand}:${evento.voice}:${evento.midi}`
    const abierta = abiertas.get(clave)

    if (evento.tieStop && abierta) {
      const finActual = evento.inicioBeat + evento.duracionBeats
      abierta.duracionBeats = Math.max(abierta.duracionBeats, finActual - abierta.inicioBeat)
      if (!evento.tieStart) abiertas.delete(clave)
      continue
    }

    const copia = { ...evento }
    resultado.push(copia)
    if (evento.tieStart) abiertas.set(clave, copia)
  }

  return resultado
}

/**
 * Construye la línea de tiempo de reproducción para una partitura y velocidad dadas.
 * @param score Partitura a reproducir.
 * @param velocidad Factor de velocidad (sin cambio de afinación).
 * @returns Eventos en segundos y duración total de la obra.
 */
export function construirLineaDeTiempo(
  score: ScoreModel,
  velocidad: number = VELOCIDAD_REPRODUCCION_DEFECTO,
): LineaTiempoReproduccion {
  const eventosAbsolutos = aplanarYFusionarLigaduras(score)
  const duracionTotalBeats = calcularBeatsTotales(score)

  const eventos: EventoProgramado[] = eventosAbsolutos
    .filter((evento) => evento.duracionBeats > 0)
    .map((evento) => ({
      midi: evento.midi,
      inicioSegundos: beatsASegundos(evento.inicioBeat, score.tempoBpm, velocidad),
      duracionSegundos: beatsASegundos(evento.duracionBeats, score.tempoBpm, velocidad),
      velocity: VELOCIDAD_NOTA_MIDI,
      hand: evento.hand,
    }))
    .sort((a, b) => a.inicioSegundos - b.inicioSegundos || a.midi - b.midi)

  return {
    eventos,
    duracionTotalBeats,
    duracionTotalSegundos: beatsASegundos(duracionTotalBeats, score.tempoBpm, velocidad),
  }
}
