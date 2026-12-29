import {
  normalizarSimboloAcorde,
  obtenerAcordeTonal,
  obtenerAcordesDiatonicos,
  obtenerEscalaTonalidad,
  semitonoDesdeClaseAltura,
} from './analisisTonal'
import { ARMADURA_DEFECTO, SEMITONOS_POR_OCTAVA, TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'
import { beatsPorCompas } from '../modelo/notas'
import type { Measure, NoteEvent, ScoreModel } from '../modelo/tipos'
import { clonarPartitura } from '../simplificacion/utilidades'

/** Acorde candidato para un compás, ordenado de mayor a menor puntuación. */
export interface CandidatoAcorde {
  symbol: string
  puntuacion: number
}

/** Cifrado propuesto para un tramo del compás cuando el acompañamiento cambia de acorde. */
export interface TramoArmonico {
  symbol: string
  startBeat: number
}

/** Propuesta de armonización editable para un compás. */
export interface PropuestaArmonica {
  /** Índice del compás dentro de `ScoreModel.measures` (clave estable para edición). */
  indice: number
  /** Número de compás visible en la partitura. */
  numeroCompas: number
  /** Mejores candidatos para el compás, ordenados de mayor a menor puntuación. */
  candidatos: CandidatoAcorde[]
  /** Cifrado efectivo: el elegido a mano, el existente o el mejor candidato. */
  elegido: string
  /** `true` si el compás ya traía cifrado en la partitura de entrada. */
  existente: boolean
  /** Cifrados por tramo cuando la mano izquierda cambia de acorde dentro del compás. */
  tramos?: readonly TramoArmonico[]
}

/** Opciones del armonizador automático (RF-06). */
export interface OpcionesArmonizacion {
  /** Número máximo de candidatos devueltos por compás. */
  maxCandidatos: number
  /** Cifrado elegido a mano por índice de compás; encadena las propuestas siguientes. */
  seleccion: Readonly<Record<number, string>>
}

/** Opciones por defecto: top 3 candidatos por compás (RF-06.2) y sin selección manual. */
export const OPCIONES_ARMONIZACION_DEFECTO: OpcionesArmonizacion = {
  maxCandidatos: 3,
  seleccion: {},
}

/** Posiciones (en negras) de los tiempos fuertes según la indicación de compás. */
const POSICIONES_TIEMPOS_FUERTES: Record<string, readonly number[]> = {
  '4/4': [0, 2],
  '2/4': [0],
  '3/4': [0],
  '6/8': [0, 1.5],
}

const PESO_TIEMPO_FUERTE = 1.5
const PESO_TIEMPO_DEBIL = 1
const PESO_MELODIA = 1
const PESO_ACORDE_TONO = 2
const PESO_ACORDE_RAIZ = 1.5
const PESO_NOTA_AJENA = 1.5
const PESO_MANO_IZQUIERDA = 1
const PESO_BAJO_RAIZ = 1.5
const PESO_ACORDE_DISMINUIDO = -2
const BONUS_CADENCIA_FINAL = 1.5

/** Prioridad de los grados diatónicos en mayor: I, IV, V y vi por delante. */
const PESOS_GRADOS_MAYOR: readonly number[] = [3, 0.5, 0, 2, 2, 1.5, -2]
/** Prioridad de los grados diatónicos en menor natural: i, iv, v y VI por delante. */
const PESOS_GRADOS_MENOR: readonly number[] = [3, -0.5, 1, 2, 1.5, 2, 0.5]

/** Bonificaciones de progresión por par de grados `previo-actual`. */
const BONUS_TRANSICIONES: Record<string, number> = {
  '4-0': 3,
  '3-4': 2,
  '1-4': 2,
}

const GRADO_TONICA = 0
const POSICION_INICIO_COMPAS = 0
const SUFIJO_MENOR_TONALIDAD = 'm'
const SUFIJO_DIMINUIDO = 'dim'
const FACTOR_REDONDEO_PUNTUACION = 100
const MINIMO_CLASES_ACORDE_IZQUIERDA = 2

interface CandidatoInterno {
  symbol: string
  grado: number
  pcRaiz: number
  pcsAcorde: Set<number>
  pcsEscala: Set<number>
}

/**
 * Normaliza una altura MIDI a su clase de altura dentro de una octava.
 * @param midi Altura MIDI.
 * @returns Semitono entre 0 y 11.
 */
function claseMidi(midi: number): number {
  return ((midi % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
}

/**
 * Indica si el evento tiene duración métrica y no es un adorno.
 * @param evento Evento a comprobar.
 * @returns `true` si el evento participa en el análisis armónico.
 */
function esEventoMetrico(evento: NoteEvent): boolean {
  return !evento.isGraceNote && evento.durationBeats > 0
}

/**
 * Devuelve las posiciones de tiempo fuerte del compás según su indicación.
 * @param compas Compás analizado.
 * @returns Posiciones en negras consideradas fuertes.
 */
function posicionesFuertes(compas: Measure): readonly number[] {
  const clave = `${compas.timeSignature[0]}/${compas.timeSignature[1]}`
  return POSICIONES_TIEMPOS_FUERTES[clave] ?? [POSICION_INICIO_COMPAS]
}

/**
 * Indica si un inicio coincide con un tiempo fuerte del compás.
 * @param compas Compás analizado.
 * @param startBeat Inicio en negras.
 * @returns `true` si el inicio es un tiempo fuerte.
 */
function esTiempoFuerte(compas: Measure, startBeat: number): boolean {
  return posicionesFuertes(compas).some(
    (posicion) => Math.abs(posicion - startBeat) <= TOLERANCIA_METRICA_BEATS,
  )
}

/**
 * Calcula el peso de un evento en la puntuación: duración por fuerza del tiempo.
 * @param compas Compás analizado.
 * @param evento Evento musical.
 * @returns Peso positivo.
 */
function pesoEvento(compas: Measure, evento: NoteEvent): number {
  const pesoRitmo = esTiempoFuerte(compas, evento.startBeat)
    ? PESO_TIEMPO_FUERTE
    : PESO_TIEMPO_DEBIL
  return Math.max(evento.durationBeats, TOLERANCIA_METRICA_BEATS) * pesoRitmo
}

/**
 * Extrae las notas que representan la melodía del compás. Si hay notas marcadas
 * como `isMelody` se usan solo esas; si no, todas las de la mano derecha.
 * @param compas Compás analizado.
 * @returns Eventos melódicos en el compás.
 */
function eventosMelodia(compas: Measure): NoteEvent[] {
  const derecha = compas.events.filter(
    (evento) => esEventoMetrico(evento) && evento.hand === 'right',
  )
  const marcados = derecha.filter((evento) => evento.isMelody)
  return marcados.length > 0 ? marcados : derecha
}

/**
 * Extrae los eventos de la mano izquierda existente, usados como evidencia armónica.
 * @param compas Compás analizado.
 * @returns Eventos métricos de la mano izquierda.
 */
function eventosIzquierda(compas: Measure): NoteEvent[] {
  return compas.events.filter(
    (evento) => esEventoMetrico(evento) && evento.hand === 'left',
  )
}

/**
 * Construye las tríadas diatónicas de una tonalidad con sus clases de altura.
 * @param tonalidad Tonalidad del compás (`C`, `Bb`, `F#m`, etc.).
 * @returns Candidatos internos en orden de grado.
 */
function construirCandidatosDiatonicos(tonalidad: string): CandidatoInterno[] {
  const acordes = obtenerAcordesDiatonicos(tonalidad)
  const escala = obtenerEscalaTonalidad(tonalidad)
  const pcsEscala = new Set(escala.map(semitonoDesdeClaseAltura))
  return acordes.map((symbol, grado) => {
    const acorde = obtenerAcordeTonal(symbol)
    const notas = acorde?.notas ?? [symbol]
    return {
      symbol,
      grado,
      pcRaiz: semitonoDesdeClaseAltura(acorde?.tonica ?? notas[0]),
      pcsAcorde: new Set(notas.map(semitonoDesdeClaseAltura)),
      pcsEscala,
    }
  })
}

/**
 * Obtiene los pesos de grado según el modo de la tonalidad.
 * @param tonalidad Tonalidad del compás.
 * @returns Ponderación de cada grado diatónico.
 */
function pesosDeGrado(tonalidad: string): readonly number[] {
  return tonalidad.trim().endsWith(SUFIJO_MENOR_TONALIDAD)
    ? PESOS_GRADOS_MENOR
    : PESOS_GRADOS_MAYOR
}

/**
 * Suma la puntuación de un conjunto de eventos frente a un acorde candidato.
 * @param candidato Acorde evaluado.
 * @param compas Compás de los eventos.
 * @param eventos Notas que se puntúan.
 * @param factor Multiplicador de peso para la fuente de notas.
 * @param puntuacion Acumulador de puntuación.
 * @returns Puntuación actualizada.
 */
function puntuarEventos(
  candidato: CandidatoInterno,
  compas: Measure,
  eventos: readonly NoteEvent[],
  factor: number,
  puntuacion: number,
): number {
  let total = puntuacion
  for (const evento of eventos) {
    const pc = claseMidi(evento.midi)
    const peso = pesoEvento(compas, evento) * factor
    if (candidato.pcsAcorde.has(pc)) {
      total += peso * PESO_ACORDE_TONO
      if (pc === candidato.pcRaiz) total += peso * PESO_ACORDE_RAIZ
    } else if (!candidato.pcsEscala.has(pc)) {
      total -= peso * PESO_NOTA_AJENA
    }
  }
  return total
}

/**
 * Puntúa una candidata combinando melodía, mano izquierda, grado y bajo.
 * @param candidato Acorde evaluado.
 * @param compas Compás analizado.
 * @param melodia Notas melódicas del compás.
 * @param izquierda Notas de la mano izquierda existente.
 * @param pesosGrado Ponderación por grado diatónico.
 * @returns Puntuación local sin transiciones ni cadencia final.
 */
function puntuarCandidato(
  candidato: CandidatoInterno,
  compas: Measure,
  melodia: readonly NoteEvent[],
  izquierda: readonly NoteEvent[],
  pesosGrado: readonly number[],
): number {
  let total = pesosGrado[candidato.grado] ?? 0
  if (candidato.symbol.includes(SUFIJO_DIMINUIDO)) total += PESO_ACORDE_DISMINUIDO
  total = puntuarEventos(candidato, compas, melodia, PESO_MELODIA, total)
  total = puntuarEventos(candidato, compas, izquierda, PESO_MANO_IZQUIERDA, total)

  // El bajo de la mano izquierda refuerza la fundamental del acorde propuesto.
  if (izquierda.length > 0) {
    const bajo = izquierda.reduce((minimo, evento) =>
      evento.midi < minimo.midi ? evento : minimo,
    )
    if (claseMidi(bajo.midi) === candidato.pcRaiz) {
      total += pesoEvento(compas, bajo) * PESO_BAJO_RAIZ
    }
  }
  return total
}

/**
 * Busca el grado diatónico correspondiente a un cifrado existente por su fundamental.
 * @param simbolo Cifrado existente.
 * @param candidatos Candidatos diatónicos de la tonalidad actual.
 * @returns Grado 0–6 o `null` si el cifrado no es diatónico.
 */
function gradoDeSimbolo(
  simbolo: string,
  candidatos: readonly CandidatoInterno[],
): number | null {
  const acorde = obtenerAcordeTonal(simbolo)
  if (!acorde) return null
  const pc = semitonoDesdeClaseAltura(acorde.tonica)
  const encontrado = candidatos.find((candidato) => candidato.pcRaiz === pc)
  return encontrado ? encontrado.grado : null
}

/**
 * Calcula el peso armónico total del compás para escalar la cadencia final.
 * @param compas Compás analizado.
 * @param melodia Notas melódicas.
 * @param izquierda Notas de la mano izquierda.
 * @returns Suma de pesos de los eventos considerados.
 */
function pesoTotalCompas(
  compas: Measure,
  melodia: readonly NoteEvent[],
  izquierda: readonly NoteEvent[],
): number {
  let total = 0
  for (const evento of melodia) total += pesoEvento(compas, evento)
  for (const evento of izquierda) total += pesoEvento(compas, evento)
  return total
}

/**
 * Agrupa eventos por su posición de inicio con la tolerancia métrica.
 * @param eventos Eventos musicales.
 * @returns Grupos ordenados por inicio, cada uno con sus eventos simultáneos.
 */
function agruparPorInicio(eventos: readonly NoteEvent[]): { inicio: number; eventos: NoteEvent[] }[] {
  const grupos: { inicio: number; eventos: NoteEvent[] }[] = []
  const ordenados = [...eventos].sort((a, b) => a.startBeat - b.startBeat)
  for (const evento of ordenados) {
    const ultimo = grupos[grupos.length - 1]
    if (ultimo && Math.abs(ultimo.inicio - evento.startBeat) <= TOLERANCIA_METRICA_BEATS) {
      ultimo.eventos.push(evento)
    } else {
      grupos.push({ inicio: evento.startBeat, eventos: [evento] })
    }
  }
  return grupos
}

/**
 * Divide el compás en tramos temporales según los cambios de sonoridad de la
 * mano izquierda. Solo toma bloques con al menos dos clases de altura y distintos
 * del bloque anterior, para no fragmentar arpegios de una sola nota.
 * @param compas Compás analizado.
 * @param izquierda Eventos métricos de la mano izquierda.
 * @returns Tramos contiguos que cubren el compás; vacío si no hay cambio real.
 */
function tramosPorCambioArmonico(
  compas: Measure,
  izquierda: readonly NoteEvent[],
): { inicio: number; fin: number }[] {
  const totalBeats = beatsPorCompas(compas.timeSignature)
  if (totalBeats <= 0 || izquierda.length === 0) return []

  const inicios: number[] = [POSICION_INICIO_COMPAS]
  let firmaAnterior: string | null = null
  for (const grupo of agruparPorInicio(izquierda)) {
    const clases = Array.from(
      new Set(grupo.eventos.map((evento) => claseMidi(evento.midi))),
    ).sort((a, b) => a - b)
    if (clases.length < MINIMO_CLASES_ACORDE_IZQUIERDA) continue

    const firma = clases.join(',')
    const esInicioInterno =
      grupo.inicio > TOLERANCIA_METRICA_BEATS &&
      grupo.inicio < totalBeats - TOLERANCIA_METRICA_BEATS
    if (firmaAnterior !== null && firma !== firmaAnterior && esInicioInterno) {
      if (inicios[inicios.length - 1] !== grupo.inicio) inicios.push(grupo.inicio)
    }
    firmaAnterior = firma
  }

  if (inicios.length < 2) return []
  return inicios.map((inicio, posicion) => ({
    inicio,
    fin: posicion + 1 < inicios.length ? inicios[posicion + 1] : totalBeats,
  }))
}

/**
 * Calcula el mejor cifrado por tramo cuando la mano izquierda cambia de acorde
 * dentro del compás. Cada tramo se puntúa solo con las notas de acompañamiento
 * de ese tramo, encadenando las transiciones entre tramos consecutivos.
 * @param compas Compás analizado.
 * @param candidatos Tríadas diatónicas de la tonalidad.
 * @param izquierda Eventos métricos de la mano izquierda.
 * @param pesosGrado Ponderación por grado diatónico.
 * @param gradoPrevio Grado del cifrado anterior al compás, si existe.
 * @returns Tramos con cifrado, o `undefined` si no hay dos acordes distintos.
 */
function calcularTramosArmonicos(
  compas: Measure,
  candidatos: readonly CandidatoInterno[],
  izquierda: readonly NoteEvent[],
  pesosGrado: readonly number[],
  gradoPrevio: number | null,
): TramoArmonico[] | undefined {
  const segmentos = tramosPorCambioArmonico(compas, izquierda)
  if (segmentos.length < 2) return undefined

  const tramos: TramoArmonico[] = []
  let gradoActual = gradoPrevio
  for (const segmento of segmentos) {
    const izquierdaTramo = izquierda.filter(
      (evento) =>
        evento.startBeat >= segmento.inicio - TOLERANCIA_METRICA_BEATS &&
        evento.startBeat < segmento.fin - TOLERANCIA_METRICA_BEATS,
    )
    let mejor: { candidato: CandidatoInterno; puntuacion: number } | null = null
    for (const candidato of candidatos) {
      let puntuacion = puntuarCandidato(
        candidato,
        compas,
        [],
        izquierdaTramo,
        pesosGrado,
      )
      if (gradoActual !== null) {
        puntuacion += BONUS_TRANSICIONES[`${gradoActual}-${candidato.grado}`] ?? 0
      }
      if (mejor === null || puntuacion > mejor.puntuacion) {
        mejor = { candidato, puntuacion }
      }
    }
    if (mejor === null) continue

    const anterior = tramos[tramos.length - 1]
    if (!anterior || anterior.symbol !== mejor.candidato.symbol) {
      tramos.push({ symbol: mejor.candidato.symbol, startBeat: segmento.inicio })
    }
    gradoActual = mejor.candidato.grado
  }

  return tramos.length > 1 ? tramos : undefined
}

/**
 * Devuelve el último cifrado válido de un compás (el de mayor `startBeat`).
 * @param compas Compás con anotaciones de acordes.
 * @returns Símbolo del último acorde o `null` si no hay cifrado válido.
 */
function ultimoCifrado(compas: Measure): string | null {
  const validos = (compas.chords ?? [])
    .filter((acorde) => obtenerAcordeTonal(acorde.symbol) !== null)
    .sort((a, b) => a.startBeat - b.startBeat)
  return validos.length > 0 ? validos[validos.length - 1].symbol : null
}

/**
 * Armoniza una partitura de forma determinista (RF-06): por cada compás sin
 * cifrado puntúa las tríadas diatónicas de su tonalidad con la melodía y la mano
 * izquierda actual, aplica pesos en tiempos fuertes, transiciones naturales y
 * resolución final en la tónica. Devuelve los mejores candidatos por compás.
 * Devuelve propuesta para todo compás con melodía o con cifrado existente:
 * los compases con cifrado conservan ese cifrado como `elegido` y `existente`.
 * La selección manual de un compás se usa como grado previo del siguiente.
 * Es una función pura: no muta la partitura de entrada.
 * @param score Partitura a armonizar.
 * @param opciones Parciales que sobrescriben las opciones por defecto.
 * @returns Propuestas ordenadas por compás; solo omite compases sin notas ni cifrado.
 */
export function armonizarMelodia(
  score: ScoreModel,
  opciones: Partial<OpcionesArmonizacion> = {},
): PropuestaArmonica[] {
  const opcionesCompletas: OpcionesArmonizacion = {
    ...OPCIONES_ARMONIZACION_DEFECTO,
    ...opciones,
  }
  const tonalidadDefecto = score.measures[0]?.keySignature ?? ARMADURA_DEFECTO
  const propuestas: PropuestaArmonica[] = []
  let gradoPrevio: number | null = null

  score.measures.forEach((compas, indice) => {
    const tonalidad = compas.keySignature || tonalidadDefecto
    const candidatos = construirCandidatosDiatonicos(tonalidad)
    if (candidatos.length === 0) return

    const cifradoExistente = ultimoCifrado(compas)
    const seleccionManual = normalizarSimboloAcorde(opcionesCompletas.seleccion[indice] ?? '')
    const cifradoEfectivo = seleccionManual ?? cifradoExistente

    const melodiaDerecha = eventosMelodia(compas)
    const izquierda = eventosIzquierda(compas)
    const melodia = melodiaDerecha.length > 0 ? melodiaDerecha : izquierda
    const evidenciaIzquierda = melodiaDerecha.length > 0 ? izquierda : []

    // Sin notas no se puede puntuar, pero un cifrado efectivo marca la transición siguiente.
    if (melodia.length === 0) {
      if (cifradoEfectivo) gradoPrevio = gradoDeSimbolo(cifradoEfectivo, candidatos)
      return
    }

    const pesosGrado = pesosDeGrado(tonalidad)
    const pesoTotal = pesoTotalCompas(compas, melodia, evidenciaIzquierda)
    const esUltimoCompas = indice === score.measures.length - 1

    const puntuados = candidatos.map((candidato) => {
      let puntuacion = puntuarCandidato(
        candidato,
        compas,
        melodia,
        evidenciaIzquierda,
        pesosGrado,
      )
      if (gradoPrevio !== null) {
        puntuacion += BONUS_TRANSICIONES[`${gradoPrevio}-${candidato.grado}`] ?? 0
      }
      if (esUltimoCompas && candidato.grado === GRADO_TONICA) {
        puntuacion += pesoTotal * BONUS_CADENCIA_FINAL
      }
      return { candidato, puntuacion }
    })

    puntuados.sort((a, b) => b.puntuacion - a.puntuacion)
    const mejores = puntuados.slice(0, opcionesCompletas.maxCandidatos)
    if (mejores.length === 0) return

    // Si el acompañamiento cambia de acorde dentro del compás, se anota cada tramo.
    const tramos = cifradoEfectivo
      ? undefined
      : calcularTramosArmonicos(
          compas,
          candidatos,
          izquierda,
          pesosGrado,
          gradoPrevio,
        )

    const elegido = cifradoEfectivo ?? tramos?.[0].symbol ?? mejores[0].candidato.symbol
    propuestas.push({
      indice,
      numeroCompas: compas.number,
      candidatos: mejores.map(({ candidato, puntuacion }) => ({
        symbol: candidato.symbol,
        puntuacion: Math.round(puntuacion * FACTOR_REDONDEO_PUNTUACION) / FACTOR_REDONDEO_PUNTUACION,
      })),
      elegido,
      existente: cifradoExistente !== null,
      ...(tramos ? { tramos } : {}),
    })

    // El compás siguiente encadena con el cifrado efectivo, no con el automático.
    if (cifradoEfectivo) {
      gradoPrevio = gradoDeSimbolo(cifradoEfectivo, candidatos)
    } else if (tramos) {
      gradoPrevio = gradoDeSimbolo(tramos[tramos.length - 1].symbol, candidatos)
    } else {
      gradoPrevio = mejores[0].candidato.grado
    }
  })

  return propuestas
}

/**
 * Aplica las propuestas del armonizador a una copia de la partitura (RF-06.3).
 * Cada selección manual sustituye el cifrado del compás por ese único acorde al
 * inicio (también si el compás ya traía cifrado); sin selección manual, los
 * compases con cifrado original se dejan intactos y los demás reciben los acordes
 * sugeridos (uno por tramo si el acompañamiento cambia dentro del compás) con
 * `isSuggested: true`.
 * @param score Partitura de origen.
 * @param propuestas Propuestas devueltas por `armonizarMelodia`.
 * @param seleccion Símbolos elegidos manualmente por índice de compás.
 * @returns Copia de la partitura con los acordes resultantes.
 */
export function aplicarPropuestaArmonica(
  score: ScoreModel,
  propuestas: readonly PropuestaArmonica[],
  seleccion: Readonly<Record<number, string>> = {},
): ScoreModel {
  const copia = clonarPartitura(score)
  const propuestasPorIndice = new Map(propuestas.map((propuesta) => [propuesta.indice, propuesta]))
  copia.measures = copia.measures.map((compas, indice) => {
    const manual = normalizarSimboloAcorde(seleccion[indice] ?? '')
    if (manual) {
      const yaTeniaCifrado = (compas.chords?.length ?? 0) > 0
      return {
        ...compas,
        chords: [
          {
            symbol: manual,
            startBeat: 0,
            ...(yaTeniaCifrado ? {} : { isSuggested: true }),
          },
        ],
      }
    }
    if ((compas.chords?.length ?? 0) > 0) return compas
    const propuesta = propuestasPorIndice.get(indice)
    const tramos = (propuesta?.tramos ?? [])
      .map((tramo) => ({ symbol: normalizarSimboloAcorde(tramo.symbol), startBeat: tramo.startBeat }))
      .filter(
        (tramo): tramo is { symbol: string; startBeat: number } => tramo.symbol !== null,
      )
    if (tramos.length > 0) {
      return {
        ...compas,
        chords: tramos.map((tramo) => ({ ...tramo, isSuggested: true })),
      }
    }
    const sugerido = normalizarSimboloAcorde(propuesta?.elegido ?? '')
    if (!sugerido) return compas
    return {
      ...compas,
      chords: [{ symbol: sugerido, startBeat: 0, isSuggested: true }],
    }
  })
  return copia
}
