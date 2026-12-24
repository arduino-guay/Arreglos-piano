import {
  detectarAcorde,
  nombreNotaDesdeMidi,
  obtenerAcordeTonal,
  semitonoDesdeClaseAltura,
  type AcordeTonal,
} from '../armonia/analisisTonal'
import { SEMITONOS_POR_OCTAVA, TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'
import type { Measure, NoteEvent, ScoreModel } from '../modelo/tipos'
import {
  agruparPorManoYVoz,
  clonarCompas,
  clonarEvento,
  clavePosicion,
  sonIguales,
} from './utilidades'

const MITAD_OCTAVA_SEMITONOS = SEMITONOS_POR_OCTAVA / 2
const INDICE_QUINTA_ACORDE = 2
const CANTIDAD_NOTAS_FUNDAMENTAL_QUINTA = 2
const MAXIMO_AJUSTES_OCTAVA = 8

/** Opciones de la regla de colapso de arpegios. */
export interface OpcionesColapsoArpegios {
  /** `fundamental` deja la raíz; `acorde` genera un acorde en bloque. */
  modo: 'fundamental' | 'acorde'
  /** Duración máxima de cada nota para formar parte de un arpegio. */
  maxDuracionNotaBeats: number
  /** Número mínimo de notas contiguas para detectar un arpegio. */
  minimoNotas: number
  /** Número de notas del acorde en bloque (`1` raíz, `2` raíz+quinta, `3` tríada). */
  cantidadNotasAcorde: number
  /** Duración total máxima de la secuencia colapsada. */
  duracionMaximaSecuenciaBeats: number
  /** Impide colapsar secuencias que contengan notas marcadas como melodía. */
  respetarMelodia: boolean
}

export const OPCIONES_COLAPSO_ARPEGIOS_DEFECTO: OpcionesColapsoArpegios = {
  modo: 'acorde',
  maxDuracionNotaBeats: 1,
  minimoNotas: 3,
  cantidadNotasAcorde: CANTIDAD_NOTAS_FUNDAMENTAL_QUINTA,
  duracionMaximaSecuenciaBeats: 4,
  respetarMelodia: true,
}

interface GrupoInicioAgrupado {
  inicio: number
  eventos: NoteEvent[]
}

/**
 * Agrupa eventos por inicio exacto para detectar notas simultáneas frente a
 * notas secuenciales de un arpegio.
 * @param eventos Eventos de una mano y voz.
 * @returns Grupos ordenados por inicio.
 */
function agruparInicios(eventos: NoteEvent[]): GrupoInicioAgrupado[] {
  const mapa = new Map<string, GrupoInicioAgrupado>()
  for (const evento of eventos) {
    const clave = clavePosicion(evento.startBeat)
    const grupo = mapa.get(clave)
    if (grupo) grupo.eventos.push(evento)
    else mapa.set(clave, { inicio: evento.startBeat, eventos: [evento] })
  }
  return Array.from(mapa.values()).sort((a, b) => a.inicio - b.inicio)
}

/**
 * Calcula la altura MIDI de una clase de altura más cercana a una referencia.
 * @param referencia Altura MIDI de referencia.
 * @param clase Clase de altura tonal, por ejemplo `E`.
 * @returns MIDI de la misma clase lo más próximo posible a la referencia.
 */
function midiMasCercano(referencia: number, clase: string): number {
  const semitono = semitonoDesdeClaseAltura(clase)
  const baseReferencia = referencia - (((referencia % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA)
  let candidato = baseReferencia + semitono
  let vueltas = 0
  while (candidato - referencia > MITAD_OCTAVA_SEMITONOS && vueltas < MAXIMO_AJUSTES_OCTAVA) {
    candidato -= SEMITONOS_POR_OCTAVA
    vueltas += 1
  }
  vueltas = 0
  while (referencia - candidato > MITAD_OCTAVA_SEMITONOS && vueltas < MAXIMO_AJUSTES_OCTAVA) {
    candidato += SEMITONOS_POR_OCTAVA
    vueltas += 1
  }
  return candidato
}

/**
 * Selecciona las notas del cifrado que formarán el acorde en bloque.
 * @param notas Notas del cifrado devueltas por `tonal`.
 * @param cantidad Cantidad deseada de notas.
 * @returns Notas seleccionadas en orden de raíz a quinta/tercera.
 */
function seleccionarNotasAcorde(notas: string[], cantidad: number): string[] {
  if (cantidad <= 1 || notas.length <= 1) return [notas[0]]
  if (cantidad === CANTIDAD_NOTAS_FUNDAMENTAL_QUINTA) {
    return [notas[0], notas[INDICE_QUINTA_ACORDE] ?? notas[1]]
  }
  return notas.slice(0, cantidad)
}

/**
 * Genera las alturas del reemplazo de un arpegio (una nota raíz o un acorde cerrado).
 * @param primeraNota Primera nota de la secuencia.
 * @param acorde Cifrado detectado.
 * @param opciones Opciones de la regla.
 * @returns Alturas MIDI ascendentes del reemplazo.
 */
function construirMidisReemplazo(
  primeraNota: NoteEvent,
  acorde: AcordeTonal,
  opciones: OpcionesColapsoArpegios,
): number[] {
  if (opciones.modo === 'fundamental') {
    return [midiMasCercano(primeraNota.midi, acorde.tonica || acorde.notas[0])]
  }

  const notas = seleccionarNotasAcorde(acorde.notas, opciones.cantidadNotasAcorde)
  const midis = [midiMasCercano(primeraNota.midi, notas[0])]
  for (let indice = 1; indice < notas.length; indice += 1) {
    const anterior = midis[indice - 1]
    const semitonoObjetivo = semitonoDesdeClaseAltura(notas[indice])
    const semitonoAnterior =
      ((anterior % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
    let intervalo = (semitonoObjetivo - semitonoAnterior + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
    if (intervalo === 0) intervalo = SEMITONOS_POR_OCTAVA
    midis.push(anterior + intervalo)
  }
  return midis
}

/**
 * Construye los eventos que sustituyen una secuencia arpegiada.
 * @param eventosSecuencia Notas originales de la secuencia.
 * @param acorde Cifrado detectado con `tonal`.
 * @param tonalidad Armadura del compás para el nombre enarmónico.
 * @param opciones Opciones de la regla.
 * @returns Eventos de reemplazo con la duración total de la secuencia.
 */
function construirReemplazo(
  eventosSecuencia: NoteEvent[],
  acorde: AcordeTonal,
  tonalidad: string,
  opciones: OpcionesColapsoArpegios,
): NoteEvent[] {
  const primera = eventosSecuencia[0]
  const ultima = eventosSecuencia[eventosSecuencia.length - 1]
  const duracionTotal = ultima.startBeat + ultima.durationBeats - primera.startBeat
  const contieneMelodia = eventosSecuencia.some((evento) => evento.isMelody)
  const midis = construirMidisReemplazo(primera, acorde, opciones)

  return midis.map((midi, indice) => ({
    id: `${primera.id}-ar${indice + 1}`,
    midi,
    pitchName: nombreNotaDesdeMidi(midi, tonalidad),
    startBeat: primera.startBeat,
    durationBeats: duracionTotal,
    voice: primera.voice,
    hand: primera.hand,
    ...(contieneMelodia && indice === midis.length - 1 ? { isMelody: true } : {}),
  }))
}

/**
 * Procesa los grupos de una mano/voz y registra los reemplazos de arpegios.
 * @param gruposInicio Grupos de notas por inicio de la voz.
 * @param opciones Opciones de la regla.
 * @param tonalidad Armadura del compás.
 * @param reemplazos Mapa de id original al reemplazo.
 * @param eliminados Conjunto de ids que dejan de existir.
 */
function procesarGrupos(
  gruposInicio: GrupoInicioAgrupado[],
  opciones: OpcionesColapsoArpegios,
  tonalidad: string,
  reemplazos: Map<string, NoteEvent[]>,
  eliminados: Set<string>,
): void {
  let secuencia: GrupoInicioAgrupado[] = []
  let finSecuencia = 0

  /** Cierra la secuencia actual y la sustituye si forma un acorde válido. */
  const cerrarSecuencia = (): void => {
    if (secuencia.length >= opciones.minimoNotas) {
      const eventosSecuencia = secuencia.map((grupo) => grupo.eventos[0])
      const respetaMelodia =
        opciones.respetarMelodia && eventosSecuencia.some((evento) => evento.isMelody)
      if (!respetaMelodia) {
        const simbolo = detectarAcorde(eventosSecuencia.map((evento) => evento.midi))
        const acorde = simbolo ? obtenerAcordeTonal(simbolo) : null
        if (acorde) {
          const reemplazo = construirReemplazo(eventosSecuencia, acorde, tonalidad, opciones)
          reemplazos.set(eventosSecuencia[0].id, reemplazo)
          for (let indice = 1; indice < eventosSecuencia.length; indice += 1) {
            eliminados.add(eventosSecuencia[indice].id)
          }
        }
      }
    }
    secuencia = []
  }

  for (const grupo of gruposInicio) {
    const evento = grupo.eventos[0]
    const esNotaUnica = grupo.eventos.length === 1
    const duracionValida =
      esNotaUnica &&
      evento.durationBeats > 0 &&
      evento.durationBeats <= opciones.maxDuracionNotaBeats + TOLERANCIA_METRICA_BEATS

    if (!duracionValida) {
      cerrarSecuencia()
      continue
    }

    if (secuencia.length > 0) {
      const contiguo = sonIguales(grupo.inicio, finSecuencia)
      const totalSecuencia =
        grupo.inicio + evento.durationBeats - secuencia[0].inicio
      if (
        !contiguo ||
        totalSecuencia > opciones.duracionMaximaSecuenciaBeats + TOLERANCIA_METRICA_BEATS
      ) {
        cerrarSecuencia()
      }
    }

    secuencia.push(grupo)
    finSecuencia = grupo.inicio + evento.durationBeats
  }
  cerrarSecuencia()
}

/**
 * Colapsa secuencias de notas arpegiadas contiguas en su acorde base usando
 * `Chord.detect` de `tonal`. Conserva inicio y duración total de la secuencia,
 * por lo que no altera la métrica del compás.
 * @param score Partitura original.
 * @param opciones Parciales que sobrescriben las opciones por defecto.
 * @returns Copia de la partitura con los arpegios detectados simplificados.
 */
export function collapseArpeggios(
  score: ScoreModel,
  opciones: Partial<OpcionesColapsoArpegios> = {},
): ScoreModel {
  const opcionesCompletas: OpcionesColapsoArpegios = {
    ...OPCIONES_COLAPSO_ARPEGIOS_DEFECTO,
    ...opciones,
  }
  return {
    ...score,
    measures: score.measures.map((compas) =>
      colapsarCompas(compas, opcionesCompletas),
    ),
  }
}

/**
 * Aplica el colapso de arpegios a un compás concreto.
 * @param compas Compás original.
 * @param opciones Opciones completas de la regla.
 * @returns Copia del compás con las secuencias sustituidas.
 */
function colapsarCompas(compas: Measure, opciones: OpcionesColapsoArpegios): Measure {
  const copia = clonarCompas(compas)
  const eventosMetricos = copia.events.filter((evento) => !evento.isGraceNote)
  if (eventosMetricos.length === 0) return copia

  const reemplazos = new Map<string, NoteEvent[]>()
  const eliminados = new Set<string>()

  for (const grupoVoz of agruparPorManoYVoz(eventosMetricos)) {
    const gruposInicio = agruparInicios(grupoVoz.eventos)
    procesarGrupos(
      gruposInicio,
      opciones,
      copia.keySignature,
      reemplazos,
      eliminados,
    )
  }

  copia.events = copia.events.flatMap((evento) => {
    if (eliminados.has(evento.id)) return []
    const reemplazo = reemplazos.get(evento.id)
    if (reemplazo) return reemplazo.map(clonarEvento)
    return [clonarEvento(evento)]
  })
  return copia
}
