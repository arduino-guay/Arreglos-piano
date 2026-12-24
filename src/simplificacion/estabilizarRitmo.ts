import { TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'
import { beatsPorCompas } from '../modelo/notas'
import type { Measure, NoteEvent, ScoreModel } from '../modelo/tipos'
import {
  agruparPorInicio,
  agruparPorManoYVoz,
  clavePosicion,
  clonarCompas,
  clonarEvento,
  redondearA,
} from './utilidades'

const SUBDIVISION_DEFECTO = 0.5
const DURACION_MINIMA_DEFECTO = 0.5

/** Opciones de la estabilización rítmica de un compás. */
export interface OpcionesEstabilizacionRitmica {
  /** Rejilla a la que se ajustan inicios y duraciones, en negras. */
  subdivisionBeats: number
  /** Duración mínima de una nota tras regularizar, en negras. */
  duracionMinimaBeats: number
  /** Figuras permitidas; si se omite se conserva la duración cuantizada. */
  duracionesPermitidas?: readonly number[]
  /** Absorber notas breves que colisionan en la misma rejilla. */
  absorberNotasBreves: boolean
  /** Da prioridad a la melodía en colisiones; si es `false`, se trata como cualquier nota. */
  respetarMelodia: boolean
}

export const OPCIONES_ESTABILIZACION_RITMICA_DEFECTO: OpcionesEstabilizacionRitmica = {
  subdivisionBeats: SUBDIVISION_DEFECTO,
  duracionMinimaBeats: DURACION_MINIMA_DEFECTO,
  absorberNotasBreves: true,
  respetarMelodia: true,
}

interface GrupoCuantizado {
  inicio: number
  inicioOriginal: number
  eventos: NoteEvent[]
  duracionDeseada: number
  contieneMelodia: boolean
}

/**
 * Limita un valor al intervalo cerrado indicado.
 * @param valor Valor a limitar.
 * @param minimo Límite inferior.
 * @param maximo Límite superior.
 * @returns Valor limitado.
 */
function limitar(valor: number, minimo: number, maximo: number): number {
  return Math.min(maximo, Math.max(minimo, valor))
}

/**
 * Ajusta un inicio a la rejilla sin superar el último inicio válido del compás.
 * @param inicio Inicio original en negras.
 * @param subdivision Tamaño de la rejilla.
 * @param duracionCompas Duración total del compás.
 * @param duracionMinima Duración mínima para dejar hueco al final.
 * @returns Inicio cuantizado.
 */
function cuantizarInicio(
  inicio: number,
  subdivision: number,
  duracionCompas: number,
  duracionMinima: number,
): number {
  const maximoInicio = Math.max(0, duracionCompas - duracionMinima)
  return limitar(redondearA(inicio, subdivision), 0, maximoInicio)
}

/**
 * Calcula la duración deseada tras cuantizar y, si hay figuras permitidas,
 * aproximarla a la figura más cercana.
 * @param duracionOriginal Duración original máxima del grupo.
 * @param opciones Opciones completas de estabilización.
 * @returns Duración deseada antes de recortar al siguiente inicio.
 */
function cuantizarDuracionDeseada(
  duracionOriginal: number,
  opciones: OpcionesEstabilizacionRitmica,
): number {
  const base = Math.max(opciones.duracionMinimaBeats, duracionOriginal)
  const redondeada = Math.max(
    opciones.duracionMinimaBeats,
    redondearA(base, opciones.subdivisionBeats),
  )
  const permitidas = opciones.duracionesPermitidas
  if (!permitidas || permitidas.length === 0) return redondeada

  let mejor = permitidas[0]
  let mejorDistancia = Math.abs(mejor - redondeada)
  for (const duracion of permitidas.slice(1)) {
    const distancia = Math.abs(duracion - redondeada)
    if (distancia < mejorDistancia) {
      mejor = duracion
      mejorDistancia = distancia
    }
  }
  return mejor
}

/**
 * Elige una duración final que no supere el hueco disponible hasta el siguiente
 * grupo, respetando las figuras permitidas cuando encajan.
 * @param deseada Duración deseada del grupo.
 * @param maximoPermitido Hueco hasta el siguiente evento o fin de compás.
 * @param opciones Opciones completas de estabilización.
 * @returns Duración final en negras; `0` si no queda hueco válido.
 */
function elegirDuracionFinal(
  deseada: number,
  maximoPermitido: number,
  opciones: OpcionesEstabilizacionRitmica,
): number {
  const permitidas = opciones.duracionesPermitidas
  if (permitidas && permitidas.length > 0) {
    const aptas = permitidas.filter(
      (duracion) => duracion > TOLERANCIA_METRICA_BEATS && duracion <= maximoPermitido + TOLERANCIA_METRICA_BEATS,
    )
    if (aptas.length > 0) {
      let mejor = aptas[0]
      let mejorDistancia = Math.abs(mejor - deseada)
      for (const duracion of aptas.slice(1)) {
        const distancia = Math.abs(duracion - deseada)
        if (distancia < mejorDistancia - TOLERANCIA_METRICA_BEATS) {
          mejor = duracion
          mejorDistancia = distancia
        }
      }
      return mejor
    }
  }

  let duracion = Math.min(deseada, maximoPermitido)
  if (opciones.subdivisionBeats > 0) {
    duracion =
      Math.floor((duracion + TOLERANCIA_METRICA_BEATS) / opciones.subdivisionBeats) *
      opciones.subdivisionBeats
    if (duracion > maximoPermitido + TOLERANCIA_METRICA_BEATS) {
      duracion -= opciones.subdivisionBeats
    }
  }
  if (duracion <= TOLERANCIA_METRICA_BEATS) duracion = maximoPermitido
  return duracion > TOLERANCIA_METRICA_BEATS ? duracion : 0
}

/**
 * Calcula el desplazamiento de un grupo entre su inicio original y la rejilla.
 * @param grupo Grupo cuantizado.
 * @returns Distancia absoluta en negras.
 */
function desfaseDeRejilla(grupo: GrupoCuantizado): number {
  return Math.abs(grupo.inicioOriginal - grupo.inicio)
}

/**
 * Decide si un grupo melódico debe sustituir a otro que cae en la misma posición
 * de la rejilla. Dos melodías nunca se fusionan: gana la más cercana al pulso,
 * desempatando por duración y luego por número de notas.
 * @param candidato Grupo nuevo.
 * @param existente Grupo ya guardado en esa posición.
 * @returns `true` si el candidato reemplaza al existente.
 */
function preferirMelodia(candidato: GrupoCuantizado, existente: GrupoCuantizado): boolean {
  const desfaseCandidato = desfaseDeRejilla(candidato)
  const desfaseExistente = desfaseDeRejilla(existente)
  if (Math.abs(desfaseCandidato - desfaseExistente) > TOLERANCIA_METRICA_BEATS) {
    return desfaseCandidato < desfaseExistente
  }
  if (
    Math.abs(candidato.duracionDeseada - existente.duracionDeseada) >
    TOLERANCIA_METRICA_BEATS
  ) {
    return candidato.duracionDeseada > existente.duracionDeseada
  }
  return candidato.eventos.length > existente.eventos.length
}

/**
 * Decide qué grupo no melódico se conserva al absorber notas que colisionan en
 * la misma posición de la rejilla: gana el de mayor duración, luego el de más
 * notas y, por último, el más cercano al pulso.
 * @param candidato Grupo nuevo.
 * @param existente Grupo ya guardado en esa posición.
 * @returns `true` si el candidato reemplaza al existente.
 */
function preferirGrupoAbsorbido(
  candidato: GrupoCuantizado,
  existente: GrupoCuantizado,
): boolean {
  if (
    Math.abs(candidato.duracionDeseada - existente.duracionDeseada) >
    TOLERANCIA_METRICA_BEATS
  ) {
    return candidato.duracionDeseada > existente.duracionDeseada
  }
  if (candidato.eventos.length !== existente.eventos.length) {
    return candidato.eventos.length > existente.eventos.length
  }
  const desfaseCandidato = desfaseDeRejilla(candidato)
  const desfaseExistente = desfaseDeRejilla(existente)
  return desfaseCandidato < desfaseExistente - TOLERANCIA_METRICA_BEATS
}

/**
 * Estabiliza una voz de un compás: ajusta inicios y duraciones a la rejilla,
 * absorbe colisiones y garantiza que ningún grupo exceda el compás ni solape
 * al siguiente. Los huecos resultantes son silencios implícitos.
 * @param eventos Eventos métricos de una mano y voz.
 * @param duracionCompas Duración total del compás en negras.
 * @param opciones Opciones completas de estabilización.
 * @returns Eventos regularizados de la voz.
 */
function estabilizarVoz(
  eventos: NoteEvent[],
  duracionCompas: number,
  opciones: OpcionesEstabilizacionRitmica,
): NoteEvent[] {
  if (eventos.length === 0 || duracionCompas <= 0) return eventos.map(clonarEvento)
  const subdivision =
    opciones.subdivisionBeats > 0 ? opciones.subdivisionBeats : duracionCompas
  const duracionMinima = Math.min(opciones.duracionMinimaBeats, duracionCompas)
  const gruposInicio = agruparPorInicio(eventos)
  const gruposCuantizados = new Map<string, GrupoCuantizado>()

  for (const grupo of gruposInicio) {
    const inicio = cuantizarInicio(grupo.inicio, subdivision, duracionCompas, duracionMinima)
    const duracionOriginalMaxima = Math.max(
      ...grupo.eventos.map((evento) => evento.durationBeats),
    )
    const duracionDeseada = cuantizarDuracionDeseada(duracionOriginalMaxima, opciones)
    const contieneMelodia =
      opciones.respetarMelodia && grupo.eventos.some((evento) => evento.isMelody)
    const clave = clavePosicion(inicio)
    const candidato: GrupoCuantizado = {
      inicio,
      inicioOriginal: grupo.inicio,
      eventos: grupo.eventos.map(clonarEvento),
      duracionDeseada,
      contieneMelodia,
    }
    const existente = gruposCuantizados.get(clave)
    if (!existente) {
      gruposCuantizados.set(clave, candidato)
      continue
    }

    if (existente.contieneMelodia && !contieneMelodia) continue
    if (!existente.contieneMelodia && contieneMelodia) {
      gruposCuantizados.set(clave, candidato)
      continue
    }

    // Dos melodías nunca se acumulan en un acorde: se elige una nota representativa.
    if (existente.contieneMelodia && contieneMelodia) {
      if (preferirMelodia(candidato, existente)) gruposCuantizados.set(clave, candidato)
      continue
    }

    if (!opciones.absorberNotasBreves) {
      existente.eventos.push(...candidato.eventos)
      existente.duracionDeseada = Math.max(existente.duracionDeseada, candidato.duracionDeseada)
      continue
    }
    if (preferirGrupoAbsorbido(candidato, existente)) {
      gruposCuantizados.set(clave, candidato)
    }
  }

  const ordenados = Array.from(gruposCuantizados.values()).sort((a, b) => a.inicio - b.inicio)
  const resultado: NoteEvent[] = []
  for (let indice = 0; indice < ordenados.length; indice += 1) {
    const grupo = ordenados[indice]
    const siguienteInicio =
      indice + 1 < ordenados.length ? ordenados[indice + 1].inicio : duracionCompas
    const maximoPermitido = Math.max(0, siguienteInicio - grupo.inicio)
    if (maximoPermitido <= TOLERANCIA_METRICA_BEATS) continue
    const duracion = elegirDuracionFinal(grupo.duracionDeseada, maximoPermitido, opciones)
    if (duracion <= TOLERANCIA_METRICA_BEATS) continue
    for (const evento of grupo.eventos) {
      resultado.push({ ...evento, startBeat: grupo.inicio, durationBeats: duracion })
    }
  }
  return resultado
}

/**
 * Aplica la estabilización rítmica a un compás, conservando los adornos intactos.
 * @param compas Compás original.
 * @param opciones Opciones completas de estabilización.
 * @returns Copia del compás con los eventos regularizados.
 */
function estabilizarCompas(
  compas: Measure,
  opciones: OpcionesEstabilizacionRitmica,
): Measure {
  const copia = clonarCompas(compas)
  const duracionCompas = beatsPorCompas(copia.timeSignature)
  if (duracionCompas <= 0) return copia

  const adornos = copia.events
    .filter((evento) => evento.isGraceNote)
    .map(clonarEvento)
  const metricos = copia.events.filter((evento) => !evento.isGraceNote)
  const salida: NoteEvent[] = [...adornos]
  for (const grupo of agruparPorManoYVoz(metricos)) {
    salida.push(...estabilizarVoz(grupo.eventos, duracionCompas, opciones))
  }
  salida.sort(
    (a, b) =>
      a.startBeat - b.startBeat ||
      Number(Boolean(b.isGraceNote)) - Number(Boolean(a.isGraceNote)) ||
      a.hand.localeCompare(b.hand) ||
      a.voice - b.voice ||
      a.midi - b.midi,
  )
  copia.events = salida
  return copia
}

/**
 * Regla pura de estabilización rítmica (RF-04.3): cuantiza inicios y duraciones,
 * absorbe notas breves en colisiones y recorta al final del compás para que la
 * suma de figuras más silencios implícitos respete la métrica exacta.
 * @param score Partitura original.
 * @param opciones Parciales que sobrescriben las opciones por defecto.
 * @returns Copia de la partitura con el ritmo estabilizado.
 */
export function estabilizarRitmo(
  score: ScoreModel,
  opciones: Partial<OpcionesEstabilizacionRitmica> = {},
): ScoreModel {
  const opcionesCompletas: OpcionesEstabilizacionRitmica = {
    ...OPCIONES_ESTABILIZACION_RITMICA_DEFECTO,
    ...opciones,
  }
  return {
    ...score,
    measures: score.measures.map((compas) => estabilizarCompas(compas, opcionesCompletas)),
  }
}
