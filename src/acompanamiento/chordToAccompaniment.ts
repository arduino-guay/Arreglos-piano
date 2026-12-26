import { nombreNotaDesdeMidi, obtenerAcordeTonal, semitonoDesdeClaseAltura } from '../armonia/analisisTonal'
import { SEMITONOS_POR_OCTAVA, TOLERANCIA_METRICA_BEATS, VOZ_DEFECTO } from '../modelo/constantes'
import { beatsPorCompas } from '../modelo/notas'
import type { Measure, NoteEvent, ScoreModel } from '../modelo/tipos'
import { clonarPartitura } from '../simplificacion/utilidades'

/** Patrones de acompañamiento disponibles para la mano izquierda (RF-05.2). */
export type PatronAcompanamiento =
  | 'acorde_compas'
  | 'dos_acordes_compas'
  | 'cuatro_acordes_compas'
  | 'acorde_quebrado'
  | 'arpegio'
  | 'bajo_alberti'

/** Determina si se sustituye la mano izquierda o se añade una voz nueva. */
export type ModoManoIzquierda = 'sustituir' | 'anadir'

/** Cantidad de notas que se toman de cada acorde. */
export type CantidadNotasAcorde = '1' | '2' | '3' | 'todas'

/** Densidad de ataques en los patrones que despliegan el acorde. */
export type DensidadAcompanamiento = 'blanca' | 'una' | 'dos'

/** Definición visible de una cantidad de notas del acorde. */
export interface DefinicionCantidadNotas {
  id: CantidadNotasAcorde
  nombre: string
  descripcion: string
}

/** Definición visible de una densidad de acompañamiento. */
export interface DefinicionDensidadAcompanamiento {
  id: DensidadAcompanamiento
  nombre: string
  descripcion: string
}

/** Densidades disponibles para acorde quebrado, arpegio y bajo Alberti. */
export const DENSIDADES_ACOMPANAMIENTO: readonly DefinicionDensidadAcompanamiento[] = [
  {
    id: 'blanca',
    nombre: '1 nota por blanca',
    descripcion: 'Dos grupos por compás: blanca y blanca (en 3/4, negra y blanca).',
  },
  {
    id: 'una',
    nombre: '1 nota por negra',
    descripcion: 'Un ataque por cada tiempo (negras).',
  },
  {
    id: 'dos',
    nombre: '2 notas por negra',
    descripcion: 'Dos ataques por cada tiempo (corcheas).',
  },
]

/** Cantidades de notas disponibles para el acompañamiento. */
export const CANTIDADES_NOTAS_ACORDE: readonly DefinicionCantidadNotas[] = [
  { id: '1', nombre: '1 nota (fundamental)', descripcion: 'Solo la fundamental del acorde.' },
  {
    id: '2',
    nombre: '2 notas (1ª + 5ª)',
    descripcion: 'Fundamental y quinta del acorde.',
  },
  { id: '3', nombre: '3 notas (tríada)', descripcion: 'Tríada del acorde.' },
  {
    id: 'todas',
    nombre: 'Todas las notas',
    descripcion: 'Todas las notas del cifrado, incluidas séptimas y extensiones.',
  },
]

/** Definición visible de un patrón de acompañamiento. */
export interface DefinicionPatronAcompanamiento {
  id: PatronAcompanamiento
  nombre: string
  descripcion: string
}

/** Patrones de acompañamiento expuestos a la interfaz. */
export const PATRONES_ACOMPANAMIENTO: readonly DefinicionPatronAcompanamiento[] = [
  {
    id: 'acorde_compas',
    nombre: '1 acorde / compás',
    descripcion: 'Redonda en el tiempo 1 con el acorde indicado.',
  },
  {
    id: 'dos_acordes_compas',
    nombre: '2 acordes / compás',
    descripcion: 'Dos blancas en los tiempos 1 y 3 (en 4/4).',
  },
  {
    id: 'cuatro_acordes_compas',
    nombre: '4 acordes / compás',
    descripcion: 'Una negra en cada tiempo.',
  },
  {
    id: 'acorde_quebrado',
    nombre: 'Acorde quebrado',
    descripcion: 'Acorde en grupos: fundamental y después 3ª + 5ª (por ejemplo 1, 3+5).',
  },
  {
    id: 'arpegio',
    nombre: 'Arpegio',
    descripcion: 'Notas del acorde ascendentes y descendentes.',
  },
  {
    id: 'bajo_alberti',
    nombre: 'Bajo Alberti',
    descripcion: 'Bajo, agudo, medio y agudo.',
  },
]

/** Opciones de generación de la mano izquierda. */
export interface OpcionesAcompanamiento {
  /** Patrón rítmico que se aplicará a cada compás con cifrado. */
  patron: PatronAcompanamiento
  /** Cantidad de notas que se extraen de cada acorde. */
  cantidadNotas: CantidadNotasAcorde
  /** Densidad de ataques por negra en acorde quebrado, arpegio y bajo Alberti. */
  densidad: DensidadAcompanamiento
  /** Sustituye la mano izquierda existente o añade una voz nueva. */
  modo: ModoManoIzquierda
  /** Tesitura cómoda [mínimo, máximo] en MIDI para la mano izquierda. */
  ambitoManoIzquierda: readonly [number, number]
}

/** Tesitura por defecto de la mano izquierda: Do2–Do4. */
const AMBITO_MANO_IZQUIERDA_DEFECTO: readonly [number, number] = [36, 60]

export const OPCIONES_ACOMPANAMIENTO_DEFECTO: OpcionesAcompanamiento = {
  patron: 'acorde_compas',
  cantidadNotas: '3',
  densidad: 'dos',
  modo: 'sustituir',
  ambitoManoIzquierda: AMBITO_MANO_IZQUIERDA_DEFECTO,
}

/**
 * Devuelve la densidad inicial recomendada para un patrón.
 * @param patron Patrón seleccionado.
 * @returns `blanca` para acorde quebrado y `dos` para el resto.
 */
export function densidadDefectoParaPatron(
  patron: PatronAcompanamiento,
): DensidadAcompanamiento {
  return patron === 'acorde_quebrado' ? 'blanca' : 'dos'
}

const VOZ_MANO_IZQUIERDA_DEFECTO = VOZ_DEFECTO + 1
const CENTRO_BAJO_VOICING = 48
const PESO_PREFERENCIA_BAJO = 50
const PESO_COMPACIDAD_VOICING = 0.01
const SEMITONOS_QUINTA_DISMINUIDA = 6
const SEMITONOS_QUINTA_JUSTA = 7
const SEMITONOS_QUINTA_AUMENTADA = 8
const CANTIDAD_ATAQUES_DOS_ACORDES = 2
const CANTIDAD_NOTAS_TRIADA = 3
const PASO_NEGRA_BEATS = 1
const PASO_CORCHEA_BEATS = 0.5
const INDICE_MEDIO_ALBERTI = 1
const INDICE_AGUDO_ALBERTI = 2
const LONGITUD_CICLO_ALBERTI = 4
const CANTIDAD_MINIMA_NOTAS_ARPEGIO = 1
const FACTOR_PERIODO_ARPEGIO = 2
const DESPLAZAMIENTO_PERIODO_ARPEGIO = 2
const CANTIDAD_GRUPOS_ACORDE_QUEBRADO = 2

interface SegmentoCrudo {
  inicio: number
  fin: number
  simbolo: string
}

interface SegmentoAcompanamiento {
  inicio: number
  fin: number
  voicing: number[]
  clases: readonly string[]
}

interface Ataque {
  inicio: number
  duracion: number
}

interface ContextoGeneracion {
  voz: number
  tonalidad: string
  crearId: () => string
}

/**
 * Busca un perfil de patrón por su identificador.
 * @param id Identificador del patrón.
 * @returns Definición encontrada.
 */
export function obtenerPatronAcompanamiento(
  id: PatronAcompanamiento,
): DefinicionPatronAcompanamiento {
  const patron = PATRONES_ACOMPANAMIENTO.find((candidato) => candidato.id === id)
  if (!patron) throw new Error(`Patrón de acompañamiento desconocido: ${id}`)
  return patron
}

/**
 * Indica si un patrón genera acordes en bloque en vez de notas aisladas.
 * @param patron Patrón a comprobar.
 * @returns `true` para los patrones de acordes en bloque.
 */
function esPatronDeBloques(patron: PatronAcompanamiento): boolean {
  return (
    patron === 'acorde_compas' ||
    patron === 'dos_acordes_compas' ||
    patron === 'cuatro_acordes_compas'
  )
}

/**
 * Indica si un patrón despliega el acorde en ataques sucesivos y admite densidad.
 * @param patron Patrón a comprobar.
 * @returns `true` para acorde quebrado, arpegio y bajo Alberti.
 */
export function patronAdmiteDensidad(patron: PatronAcompanamiento): boolean {
  return (
    patron === 'acorde_quebrado' ||
    patron === 'arpegio' ||
    patron === 'bajo_alberti'
  )
}

/**
 * Obtiene la voz base de la mano izquierda a partir de los eventos existentes.
 * @param score Partitura original.
 * @returns Número de voz de la mano izquierda o `2` si no existe.
 */
function detectarVozManoIzquierda(score: ScoreModel): number {
  for (const compas of score.measures) {
    const evento = compas.events.find((candidato) => candidato.hand === 'left')
    if (evento) return evento.voice
  }
  return VOZ_MANO_IZQUIERDA_DEFECTO
}

/**
 * Busca una voz libre para añadir el acompañamiento sin solapar la mano izquierda original.
 * @param compas Compás analizado.
 * @param vozBase Voz preferida.
 * @returns Voz disponible dentro de la mano izquierda.
 */
function vozLibreManoIzquierda(compas: Measure, vozBase: number): number {
  const usadas = new Set(
    compas.events
      .filter((evento) => evento.hand === 'left')
      .map((evento) => evento.voice),
  )
  let voz = vozBase
  while (usadas.has(voz)) voz += 1
  return voz
}

/**
 * Devuelve los semitonos de una clase de altura dentro de la octava.
 * @param clase Clase de altura interpretable por `tonal`, por ejemplo `C` o `Bb`.
 * @returns Semitono entre 0 y 11.
 */
function semitonoDeClase(clase: string): number {
  return semitonoDesdeClaseAltura(clase)
}

/**
 * Lista todas las alturas MIDI de una clase de altura dentro de un ámbito.
 * @param pc Semitono de la clase de altura.
 * @param ambito Ámbito [mínimo, máximo] en MIDI.
 * @returns Alturas ordenadas de menor a mayor.
 */
function midisEnAmbito(pc: number, ambito: readonly [number, number]): number[] {
  const [minimo, maximo] = ambito
  const primero =
    Math.ceil((minimo - pc) / SEMITONOS_POR_OCTAVA) * SEMITONOS_POR_OCTAVA + pc
  const midis: number[] = []
  for (let midi = primero; midi <= maximo; midi += SEMITONOS_POR_OCTAVA) {
    midis.push(midi)
  }
  return midis
}

/**
 * Devuelve la siguiente altura MIDI con una clase de altura dada, estrictamente mayor.
 * @param previo Altura MIDI anterior.
 * @param pc Semitono de la clase de altura buscada.
 * @returns Siguiente altura MIDI disponible.
 */
function siguienteMidiConClase(previo: number, pc: number): number {
  const resto = ((previo % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
  const delta = (pc - resto + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
  return previo + (delta === 0 ? SEMITONOS_POR_OCTAVA : delta)
}

/**
 * Genera todas las posiciones cerradas posibles (incluidas inversiones) de un acorde.
 * @param clases Clases de altura del acorde, empezando por su bajo preferido.
 * @param ambito Tesitura permitida en MIDI.
 * @returns Lista de voicings candidatos, cada uno como alturas ordenadas.
 */
function generarCandidatosVoicing(
  clases: readonly string[],
  ambito: readonly [number, number],
): number[][] {
  const pcs = clases.map(semitonoDeClase)
  const cantidad = pcs.length
  if (cantidad === 0) return []

  const candidatos = new Map<string, number[]>()
  for (let inversion = 0; inversion < cantidad; inversion += 1) {
    const primeraPc = pcs[inversion]
    for (const inicio of midisEnAmbito(primeraPc, ambito)) {
      const midis = [inicio]
      let valido = true
      for (let paso = 1; paso < cantidad; paso += 1) {
        const pc = pcs[(inversion + paso) % cantidad]
        const siguiente = siguienteMidiConClase(midis[midis.length - 1], pc)
        if (siguiente > ambito[1]) {
          valido = false
          break
        }
        midis.push(siguiente)
      }
      if (valido) candidatos.set(midis.join(','), midis)
    }
  }
  return Array.from(candidatos.values())
}

/**
 * Calcula el coste de movimiento entre un voicing candidato y el del compás anterior.
 * @param candidato Voicing propuesto.
 * @param referencia Voicing previo.
 * @returns Suma de distancias mínimas entre notas de ambos voicings.
 */
function costeMovimiento(candidato: readonly number[], referencia: readonly number[]): number {
  let coste = 0
  for (const nota of candidato) {
    coste += Math.min(...referencia.map((otra) => Math.abs(nota - otra)))
  }
  for (const nota of referencia) {
    coste += Math.min(...candidato.map((otra) => Math.abs(nota - otra)))
  }
  return coste
}

/**
 * Puntúa el primer voicing de la pieza: prefiere posición fundamental y registro central.
 * @param candidato Voicing propuesto.
 * @param pcBajo Clase de altura preferida para el bajo.
 * @returns Puntuación menor es mejor.
 */
function puntuacionInicial(candidato: readonly number[], pcBajo: number): number {
  const esBajoPreferido = candidato[0] % SEMITONOS_POR_OCTAVA === pcBajo ? 0 : PESO_PREFERENCIA_BAJO
  const apertura = candidato[candidato.length - 1] - candidato[0]
  return (
    esBajoPreferido +
    Math.abs(candidato[0] - CENTRO_BAJO_VOICING) +
    apertura * PESO_COMPACIDAD_VOICING
  )
}

/**
 * Elige el voicing de un acorde que minimiza el salto respecto al compás anterior (RF-05.3).
 * @param clases Clases de altura del acorde.
 * @param referencia Voicing del compás anterior o `null` si es el primero.
 * @param ambito Tesitura permitida en MIDI.
 * @returns Alturas del voicing elegido, o `null` si no cabe en el ámbito.
 */
function elegirVoicing(
  clases: readonly string[],
  referencia: readonly number[] | null,
  ambito: readonly [number, number],
): number[] | null {
  const candidatos = generarCandidatosVoicing(clases, ambito)
  if (candidatos.length === 0) return null

  const pcBajo = semitonoDeClase(clases[0])
  let mejor = candidatos[0]
  let mejorPuntuacion = Number.POSITIVE_INFINITY
  for (const candidato of candidatos) {
    const apertura = candidato[candidato.length - 1] - candidato[0]
    const puntuacion =
      referencia !== null
        ? costeMovimiento(candidato, referencia) + apertura * PESO_COMPACIDAD_VOICING
        : puntuacionInicial(candidato, pcBajo)
    if (puntuacion < mejorPuntuacion) {
      mejor = candidato
      mejorPuntuacion = puntuacion
    }
  }
  return mejor
}

/**
 * Obtiene las clases de altura que tocará el acompañamiento según la cantidad de notas elegida.
 * @param simbolo Cifrado americano.
 * @param cantidadNotas Cantidad de notas del acorde.
 * @returns Clases de altura en el orden devuelto por `tonal`.
 */
function clasesAcordeParaCantidad(
  simbolo: string,
  cantidadNotas: CantidadNotasAcorde,
): string[] {
  const acorde = obtenerAcordeTonal(simbolo)
  if (!acorde) return []
  if (cantidadNotas === 'todas') return acorde.notas

  const fundamental = acorde.notas[0]
  if (cantidadNotas === '1') return [fundamental]
  if (cantidadNotas === '3') return acorde.notas.slice(0, CANTIDAD_NOTAS_TRIADA)

  const pcFundamental = semitonoDeClase(fundamental)
  const quinta = acorde.notas.slice(1).find((nota) => {
    const intervalo =
      (semitonoDeClase(nota) - pcFundamental + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
    return (
      intervalo === SEMITONOS_QUINTA_JUSTA ||
      intervalo === SEMITONOS_QUINTA_DISMINUIDA ||
      intervalo === SEMITONOS_QUINTA_AUMENTADA
    )
  })
  return quinta ? [fundamental, quinta] : [fundamental]
}

/**
 * Construye los tramos de armonía de un compás a partir de sus anotaciones de acordes.
 * @param compas Compás analizado.
 * @param totalBeats Duración del compás en negras.
 * @returns Tramos ordenados que cubren el compás; vacío si no hay cifrado válido.
 */
function construirSegmentosCrudos(compas: Measure, totalBeats: number): SegmentoCrudo[] {
  if (totalBeats <= 0) return []

  const acordes = (compas.chords ?? [])
    .filter(
      (acorde) =>
        acorde.symbol.trim().length > 0 && obtenerAcordeTonal(acorde.symbol) !== null,
    )
    .map((acorde) => ({
      simbolo: acorde.symbol.trim(),
      inicio: Math.min(totalBeats, Math.max(0, acorde.startBeat)),
    }))
    .sort((a, b) => a.inicio - b.inicio)

  if (acordes.length === 0) return []
  // Si el primer cifrado empieza después del pulso 1 se prolonga hasta el inicio del compás.
  acordes[0].inicio = 0

  const segmentos: SegmentoCrudo[] = []
  for (let indice = 0; indice < acordes.length; indice += 1) {
    const inicio = acordes[indice].inicio
    const fin =
      indice + 1 < acordes.length ? acordes[indice + 1].inicio : totalBeats
    if (fin - inicio <= TOLERANCIA_METRICA_BEATS) continue

    const ultimo = segmentos[segmentos.length - 1]
    if (ultimo && ultimo.simbolo === acordes[indice].simbolo) {
      ultimo.fin = fin
    } else {
      segmentos.push({ inicio, fin, simbolo: acordes[indice].simbolo })
    }
  }
  return segmentos
}

/**
 * Calcula los voicings de todos los tramos de un compás manteniendo la conducción de voces.
 * @param compas Compás analizado.
 * @param totalBeats Duración del compás en negras.
 * @param cantidadNotas Cantidad de notas por acorde.
 * @param ambito Tesitura de la mano izquierda.
 * @param referenciaInicial Voicing del compás anterior.
 * @returns Segmentos con voicing y la referencia actualizada.
 */
function construirSegmentos(
  compas: Measure,
  totalBeats: number,
  cantidadNotas: CantidadNotasAcorde,
  ambito: readonly [number, number],
  referenciaInicial: readonly number[] | null,
): { segmentos: SegmentoAcompanamiento[]; referencia: readonly number[] | null } {
  const crudos = construirSegmentosCrudos(compas, totalBeats)
  let referencia = referenciaInicial
  const segmentos: SegmentoAcompanamiento[] = []

  for (const crudo of crudos) {
    const clases = clasesAcordeParaCantidad(crudo.simbolo, cantidadNotas)
    if (clases.length === 0) continue
    const voicing = elegirVoicing(clases, referencia, ambito)
    if (!voicing) continue
    segmentos.push({ inicio: crudo.inicio, fin: crudo.fin, voicing, clases })
    referencia = voicing
  }
  return { segmentos, referencia }
}

/**
 * Crea la rejilla de ataques de un patrón dentro de un compás.
 * @param patron Patrón seleccionado.
 * @param totalBeats Duración del compás en negras.
 * @param densidad Ataques por negra en los patrones que despliegan el acorde.
 * @returns Ataques con inicio y duración que cubren exactamente el compás.
 */
function crearAtaques(
  patron: PatronAcompanamiento,
  totalBeats: number,
  densidad: DensidadAcompanamiento,
): Ataque[] {
  if (totalBeats <= 0) return []
  const ataques: Ataque[] = []

  const anadirPorPaso = (paso: number): void => {
    for (
      let inicio = 0;
      inicio < totalBeats - TOLERANCIA_METRICA_BEATS;
      inicio += paso
    ) {
      const duracion = Math.min(paso, totalBeats - inicio)
      if (duracion > TOLERANCIA_METRICA_BEATS) ataques.push({ inicio, duracion })
    }
  }

  // En 4/4 reparte el compás en dos blancas; en 3/4, negra y blanca.
  const anadirDosGrupos = (): void => {
    const primera = Math.floor(totalBeats / CANTIDAD_GRUPOS_ACORDE_QUEBRADO)
    if (primera <= TOLERANCIA_METRICA_BEATS) {
      ataques.push({ inicio: 0, duracion: totalBeats })
      return
    }
    const segunda = totalBeats - primera
    ataques.push({ inicio: 0, duracion: primera })
    if (segunda > TOLERANCIA_METRICA_BEATS) {
      ataques.push({ inicio: primera, duracion: segunda })
    }
  }

  switch (patron) {
    case 'acorde_compas':
      ataques.push({ inicio: 0, duracion: totalBeats })
      break
    case 'dos_acordes_compas':
      anadirPorPaso(totalBeats / CANTIDAD_ATAQUES_DOS_ACORDES)
      break
    case 'cuatro_acordes_compas':
      anadirPorPaso(PASO_NEGRA_BEATS)
      break
    case 'acorde_quebrado':
    case 'arpegio':
    case 'bajo_alberti':
      if (densidad === 'blanca') {
        anadirDosGrupos()
      } else {
        anadirPorPaso(densidad === 'una' ? PASO_NEGRA_BEATS : PASO_CORCHEA_BEATS)
      }
      break
  }
  return ataques
}

/**
 * Busca el índice del tramo de armonía activo en una posición concreta.
 * @param segmentos Segmentos del compás.
 * @param posicion Posición en negras dentro del compás.
 * @returns Índice del segmento activo.
 */
function buscarSegmentoActivo(
  segmentos: readonly SegmentoAcompanamiento[],
  posicion: number,
): number {
  for (let indice = 0; indice < segmentos.length; indice += 1) {
    const segmento = segmentos[indice]
    if (
      posicion >= segmento.inicio - TOLERANCIA_METRICA_BEATS &&
      posicion < segmento.fin - TOLERANCIA_METRICA_BEATS
    ) {
      return indice
    }
  }
  return segmentos.length > 0 ? segmentos.length - 1 : -1
}

/**
 * Crea un evento de nota para la mano izquierda con su altura enarmónica correcta.
 * @param midi Altura MIDI.
 * @param inicio Inicio dentro del compás en negras.
 * @param duracion Duración en negras.
 * @param contexto Voz, tonalidad y generador de identificadores.
 * @returns Evento de nota listo para el modelo.
 */
function crearEvento(
  midi: number,
  inicio: number,
  duracion: number,
  contexto: ContextoGeneracion,
): NoteEvent {
  return {
    id: contexto.crearId(),
    midi,
    pitchName: nombreNotaDesdeMidi(midi, contexto.tonalidad),
    startBeat: inicio,
    durationBeats: duracion,
    voice: contexto.voz,
    hand: 'left',
  }
}

/**
 * Genera acordes en bloque intersecando los ataques del patrón con los tramos de armonía.
 * @param segmentos Tramos con su voicing.
 * @param ataques Ataques rítmicos del patrón.
 * @param contexto Datos de generación.
 * @returns Eventos de la mano izquierda.
 */
function generarEventosBloque(
  segmentos: readonly SegmentoAcompanamiento[],
  ataques: readonly Ataque[],
  contexto: ContextoGeneracion,
): NoteEvent[] {
  const eventos: NoteEvent[] = []
  for (const ataque of ataques) {
    const finAtaque = ataque.inicio + ataque.duracion
    for (const segmento of segmentos) {
      const inicio = Math.max(ataque.inicio, segmento.inicio)
      const fin = Math.min(finAtaque, segmento.fin)
      const duracion = fin - inicio
      if (duracion <= TOLERANCIA_METRICA_BEATS) continue

      for (const midi of segmento.voicing) {
        eventos.push(crearEvento(midi, inicio, duracion, contexto))
      }
    }
  }
  return eventos
}

/**
 * Construye la secuencia ascendente con octava superior para el arpegio (1–3–5–8).
 * @param voicing Alturas del acorde.
 * @param ambito Tesitura de la mano izquierda.
 * @returns Secuencia de alturas del arpegio.
 */
function notasArpegio(
  voicing: readonly number[],
  ambito: readonly [number, number],
): number[] {
  const ordenadas = [...voicing].sort((a, b) => a - b)
  if (ordenadas.length === 0) return []
  const octavaSuperior = ordenadas[0] + SEMITONOS_POR_OCTAVA
  return octavaSuperior <= ambito[1] ? [...ordenadas, octavaSuperior] : ordenadas
}

/**
 * Calcula el índice de un arpegio ascendente-descendente a partir del ataque.
 * @param contador Número de ataque dentro del tramo.
 * @param cantidad Notas de la secuencia de arpegio.
 * @returns Índice dentro de la secuencia de notas.
 */
function indiceArpegioAscendenteDescendente(contador: number, cantidad: number): number {
  if (cantidad <= CANTIDAD_MINIMA_NOTAS_ARPEGIO) return 0
  const periodo = cantidad * FACTOR_PERIODO_ARPEGIO - DESPLAZAMIENTO_PERIODO_ARPEGIO
  const posicion = contador % periodo
  return posicion < cantidad ? posicion : periodo - posicion
}

/**
 * Elige la siguiente altura del bajo Alberti: bajo – agudo – medio – agudo.
 * @param voicing Alturas del acorde.
 * @param contador Número de ataque dentro del tramo.
 * @returns Altura MIDI del ataque.
 */
function midiBajoAlberti(voicing: readonly number[], contador: number): number {
  const ordenadas = [...voicing].sort((a, b) => a - b)
  const bajo = ordenadas[0]
  const medio =
    ordenadas.length >= CANTIDAD_NOTAS_TRIADA ? ordenadas[INDICE_MEDIO_ALBERTI] : bajo
  const agudo =
    ordenadas[INDICE_AGUDO_ALBERTI] ??
    ordenadas[INDICE_MEDIO_ALBERTI] ??
    ordenadas[0]
  const ciclo = [bajo, agudo, medio, agudo]
  return ciclo[contador % LONGITUD_CICLO_ALBERTI]
}

/**
 * Normaliza una altura MIDI a su semitono dentro de una octava.
 * @param midi Altura MIDI.
 * @returns Semitono entre 0 y 11.
 */
function claseAlturaMidi(midi: number): number {
  return ((midi % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
}

/**
 * Reparte el voicing en dos grupos alternos para el acorde quebrado:
 * primero la fundamental y después el resto del acorde, es decir 3ª + 5ª.
 * @param segmento Tramo de armonía con voicing y clases del acorde.
 * @param contador Número de ataque dentro del tramo.
 * @returns Alturas que suenan en el ataque.
 */
function notasAcordeQuebrado(
  segmento: SegmentoAcompanamiento,
  contador: number,
): number[] {
  const ordenadas = [...segmento.voicing].sort((a, b) => a - b)
  if (ordenadas.length <= 1) return ordenadas

  const nombreFundamental = segmento.clases[0]
  const fundamental =
    nombreFundamental === undefined
      ? undefined
      : ordenadas.find((midi) => claseAlturaMidi(midi) === semitonoDeClase(nombreFundamental))
  const grupoBajo = fundamental === undefined ? ordenadas[0] : fundamental
  const resto = ordenadas.filter((midi) => midi !== grupoBajo)
  if (resto.length === 0) return [grupoBajo]
  return contador % CANTIDAD_GRUPOS_ACORDE_QUEBRADO === 0 ? [grupoBajo] : resto
}

/**
 * Genera el acorde quebrado en grupos alternos (bajo y resto del acorde).
 * @param segmentos Tramos con su voicing.
 * @param ataques Ataques rítmicos del patrón.
 * @param contexto Datos de generación.
 * @returns Eventos de la mano izquierda.
 */
function generarEventosAcordeQuebrado(
  segmentos: readonly SegmentoAcompanamiento[],
  ataques: readonly Ataque[],
  contexto: ContextoGeneracion,
): NoteEvent[] {
  const eventos: NoteEvent[] = []
  const contadoresPorSegmento = new Map<number, number>()

  for (const ataque of ataques) {
    const indiceSegmento = buscarSegmentoActivo(segmentos, ataque.inicio)
    if (indiceSegmento < 0) continue
    const segmento = segmentos[indiceSegmento]
    const contador = contadoresPorSegmento.get(indiceSegmento) ?? 0
    contadoresPorSegmento.set(indiceSegmento, contador + 1)

    for (const midi of notasAcordeQuebrado(segmento, contador)) {
      eventos.push(crearEvento(midi, ataque.inicio, ataque.duracion, contexto))
    }
  }
  return eventos
}

/**
 * Genera notas aisladas de arpegio o bajo Alberti siguiendo la armonía activa.
 * @param segmentos Tramos con su voicing.
 * @param ataques Ataques rítmicos del patrón.
 * @param patron Patrón de notas aisladas.
 * @param ambito Tesitura de la mano izquierda.
 * @param contexto Datos de generación.
 * @returns Eventos de la mano izquierda.
 */
function generarEventosNotaUnica(
  segmentos: readonly SegmentoAcompanamiento[],
  ataques: readonly Ataque[],
  patron: PatronAcompanamiento,
  ambito: readonly [number, number],
  contexto: ContextoGeneracion,
): NoteEvent[] {
  const eventos: NoteEvent[] = []
  const contadoresPorSegmento = new Map<number, number>()

  for (const ataque of ataques) {
    const indiceSegmento = buscarSegmentoActivo(segmentos, ataque.inicio)
    if (indiceSegmento < 0) continue
    const segmento = segmentos[indiceSegmento]
    const contador = contadoresPorSegmento.get(indiceSegmento) ?? 0
    contadoresPorSegmento.set(indiceSegmento, contador + 1)

    let midi: number
    if (patron === 'arpegio') {
      const secuencia = notasArpegio(segmento.voicing, ambito)
      const indice = indiceArpegioAscendenteDescendente(contador, secuencia.length)
      midi = secuencia[indice]
    } else {
      midi = midiBajoAlberti(segmento.voicing, contador)
    }
    eventos.push(crearEvento(midi, ataque.inicio, ataque.duracion, contexto))
  }
  return eventos
}

/**
 * Sustituye o crea la mano izquierda de una partitura a partir de sus anotaciones de acordes
 * (RF-05). Cada compás con cifrado se acompaña con el patrón elegido; los compases sin cifrado
 * conservan su mano izquierda original. Es una función pura: no muta la partitura de entrada.
 * @param score Partitura de origen.
 * @param opciones Parciales que sobrescriben las opciones por defecto.
 * @returns Copia de la partitura con la mano izquierda generada.
 */
export function chordToAccompaniment(
  score: ScoreModel,
  opciones: Partial<OpcionesAcompanamiento> = {},
): ScoreModel {
  const patron = opciones.patron ?? OPCIONES_ACOMPANAMIENTO_DEFECTO.patron
  const opcionesCompletas: OpcionesAcompanamiento = {
    ...OPCIONES_ACOMPANAMIENTO_DEFECTO,
    ...opciones,
    densidad: opciones.densidad ?? densidadDefectoParaPatron(patron),
  }
  const copia = clonarPartitura(score)
  const vozBase = detectarVozManoIzquierda(score)
  let referencia: readonly number[] | null = null
  let contadorNotas = 0
  const crearId = (): string => {
    contadorNotas += 1
    return `ac-${contadorNotas}`
  }

  // El acorde quebrado siempre usa al menos la tríada (fundamental, 3ª y 5ª);
  // con «Todas las notas» conserva las extensiones del cifrado.
  const cantidadNotas =
    opcionesCompletas.patron === 'acorde_quebrado' &&
    opcionesCompletas.cantidadNotas !== 'todas'
      ? '3'
      : opcionesCompletas.cantidadNotas

  copia.measures = copia.measures.map((compas) => {
    const totalBeats = beatsPorCompas(compas.timeSignature)
    const { segmentos, referencia: nuevaReferencia } = construirSegmentos(
      compas,
      totalBeats,
      cantidadNotas,
      opcionesCompletas.ambitoManoIzquierda,
      referencia,
    )
    referencia = nuevaReferencia
    if (segmentos.length === 0) return compas

    const ataques = crearAtaques(
      opcionesCompletas.patron,
      totalBeats,
      opcionesCompletas.densidad,
    )
    const voz =
      opcionesCompletas.modo === 'anadir'
        ? vozLibreManoIzquierda(compas, vozBase)
        : vozBase
    const contexto: ContextoGeneracion = {
      voz,
      tonalidad: compas.keySignature,
      crearId,
    }
    const eventosGenerados = esPatronDeBloques(opcionesCompletas.patron)
      ? generarEventosBloque(segmentos, ataques, contexto)
      : opcionesCompletas.patron === 'acorde_quebrado'
        ? generarEventosAcordeQuebrado(segmentos, ataques, contexto)
        : generarEventosNotaUnica(
            segmentos,
            ataques,
            opcionesCompletas.patron,
            opcionesCompletas.ambitoManoIzquierda,
            contexto,
          )
    if (eventosGenerados.length === 0) return compas

    if (opcionesCompletas.modo === 'sustituir') {
      return {
        ...compas,
        events: [
          ...compas.events.filter((evento) => evento.hand !== 'left'),
          ...eventosGenerados,
        ],
      }
    }
    return { ...compas, events: [...compas.events, ...eventosGenerados] }
  })

  return copia
}
