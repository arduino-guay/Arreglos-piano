import { MINIMO_DENOMINADOR_COMPAS, MINIMO_NUMERADOR_COMPAS, TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'
import { beatsPorCompas } from '../modelo/notas'
import type { Hand, Measure, NoteEvent, ScoreModel } from '../modelo/tipos'

export type TipoIncidenciaMetrica =
  | 'indicacion_invalida'
  | 'inicio_invalido'
  | 'duracion_invalida'
  | 'excede_compas'
  | 'solapamiento'

/** Problema detectado en la métrica de un compás. */
export interface IncidenciaMetrica {
  compas: number
  tipo: TipoIncidenciaMetrica
  mensaje: string
  mano?: Hand
  voz?: number
  inicioBeat?: number
}

/** Resultado de validar un compás concreto. */
export interface ValidacionCompas {
  numero: number
  duracionEsperadaBeats: number
  esValido: boolean
  incidencias: IncidenciaMetrica[]
}

/** Resultado global del validador de integridad métrica. */
export interface ResultadoValidacionMetrica {
  esValido: boolean
  compases: ValidacionCompas[]
  incidencias: IncidenciaMetrica[]
}

/**
 * Comprueba si un denominador de compás es una potencia de dos válida.
 * @param valor Denominador a comprobar.
 * @returns `true` si el valor es 1, 2, 4, 8, etc.
 */
function esPotenciaDeDos(valor: number): boolean {
  return valor >= MINIMO_DENOMINADOR_COMPAS && Number.isInteger(valor) && (valor & (valor - 1)) === 0
}

/** Agrupa los eventos de un compás por pareja mano/voz. */
function agruparPorManoYVoz(eventos: NoteEvent[]): Map<string, { mano: Hand; voz: number; eventos: NoteEvent[] }> {
  const grupos = new Map<string, { mano: Hand; voz: number; eventos: NoteEvent[] }>()
  for (const evento of eventos) {
    const clave = `${evento.hand}:${evento.voice}`
    const grupo = grupos.get(clave)
    if (grupo) grupo.eventos.push(evento)
    else grupos.set(clave, { mano: evento.hand, voz: evento.voice, eventos: [evento] })
  }
  return grupos
}

/**
 * Valida un compás: indicación, rangos de inicio/duración, desbordamiento y solapamientos.
 * Las notas de adorno se ignoran para la métrica porque no consumen tiempo.
 * @param compas Compás a validar.
 * @returns Resultado del compás con sus incidencias.
 */
function validarCompas(compas: Measure): ValidacionCompas {
  const incidencias: IncidenciaMetrica[] = []
  const [numerador, denominador] = compas.timeSignature

  if (
    !Number.isInteger(numerador) ||
    numerador < MINIMO_NUMERADOR_COMPAS ||
    !esPotenciaDeDos(denominador)
  ) {
    incidencias.push({
      compas: compas.number,
      tipo: 'indicacion_invalida',
      mensaje: `Indicación de compás inválida: ${numerador}/${denominador}.`,
    })
    return { numero: compas.number, duracionEsperadaBeats: 0, esValido: false, incidencias }
  }

  const duracionEsperada = beatsPorCompas(compas.timeSignature)

  for (const evento of compas.events) {
    if (!Number.isFinite(evento.startBeat) || evento.startBeat < 0) {
      incidencias.push({
        compas: compas.number,
        tipo: 'inicio_invalido',
        mano: evento.hand,
        voz: evento.voice,
        inicioBeat: evento.startBeat,
        mensaje: `Inicio de nota inválido en ${evento.pitchName} (${evento.startBeat}).`,
      })
      continue
    }
    if (
      !Number.isFinite(evento.durationBeats) ||
      evento.durationBeats < 0 ||
      (evento.durationBeats === 0 && !evento.isGraceNote)
    ) {
      incidencias.push({
        compas: compas.number,
        tipo: 'duracion_invalida',
        mano: evento.hand,
        voz: evento.voice,
        inicioBeat: evento.startBeat,
        mensaje: `Duración inválida en ${evento.pitchName} (${evento.durationBeats}).`,
      })
      continue
    }
    if (evento.isGraceNote) continue
    const fin = evento.startBeat + evento.durationBeats
    if (fin > duracionEsperada + TOLERANCIA_METRICA_BEATS) {
      incidencias.push({
        compas: compas.number,
        tipo: 'excede_compas',
        mano: evento.hand,
        voz: evento.voice,
        inicioBeat: evento.startBeat,
        mensaje: `La nota ${evento.pitchName} termina en el pulso ${fin} y excede el compás (${duracionEsperada}).`,
      })
    }
  }

  for (const grupo of agruparPorManoYVoz(compas.events).values()) {
    const eventosMetricos = grupo.eventos
      .filter((evento) => !evento.isGraceNote && Number.isFinite(evento.startBeat) && Number.isFinite(evento.durationBeats) && evento.durationBeats > 0)
      .sort((a, b) => a.startBeat - b.startBeat)

    let finAnterior = -Infinity
    let inicioGrupoAnterior = -Infinity
    for (const evento of eventosMetricos) {
      // Las notas con el mismo inicio forman un acorde: no son un solapamiento.
      const mismoInicio = Math.abs(evento.startBeat - inicioGrupoAnterior) <= TOLERANCIA_METRICA_BEATS
      if (!mismoInicio && evento.startBeat < finAnterior - TOLERANCIA_METRICA_BEATS) {
        incidencias.push({
          compas: compas.number,
          tipo: 'solapamiento',
          mano: grupo.mano,
          voz: grupo.voz,
          inicioBeat: evento.startBeat,
          mensaje: `Solapamiento en la voz ${grupo.voz} (${grupo.mano}) en el pulso ${evento.startBeat}.`,
        })
      }
      if (!mismoInicio) inicioGrupoAnterior = evento.startBeat
      finAnterior = Math.max(finAnterior, evento.startBeat + evento.durationBeats)
    }
  }

  return {
    numero: compas.number,
    duracionEsperadaBeats: duracionEsperada,
    esValido: incidencias.length === 0,
    incidencias,
  }
}

/**
 * Valida la integridad métrica de todos los compases de una partitura (RNF-01).
 * @param score Modelo interno a validar.
 * @returns Resultado global con detalle por compás e incidencias agregadas.
 */
export function validarIntegridadMetrica(score: ScoreModel): ResultadoValidacionMetrica {
  const compases = score.measures.map(validarCompas)
  const incidencias = compases.flatMap((compas) => compas.incidencias)
  return {
    esValido: incidencias.length === 0,
    compases,
    incidencias,
  }
}
