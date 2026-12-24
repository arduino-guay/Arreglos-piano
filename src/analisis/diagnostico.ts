import { obtenerAlteracionesTonalidad } from '../armonia/analisisTonal'
import { ARMADURA_DEFECTO, TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'
import { beatsPorCompas } from '../modelo/notas'
import type { Hand, Measure, NoteEvent, ScoreModel } from '../modelo/tipos'

/** Umbral de duración (en negras) considerado subdivisión rápida: semicorchea o menor. */
const UMBRAL_DURACION_RAPIDA_BEATS = 0.25
/** Duraciones con puntillo simple que se contabilizan como complejidad rítmica. */
const DURACIONES_PUNTILLO_BEATS: readonly number[] = [0.75, 1.5, 3]
const PESO_EVENTOS_RAPIDOS = 0.5
const PESO_SINCOPAS = 0.35
const PESO_PUNTILLOS = 0.15
const ESCALA_COMPLEJIDAD_RITMICA = 100
const DECIMALES_METRICAS = 2
const FACTOR_REDONDEO = 10 ** DECIMALES_METRICAS
const PUNTO_MEDIO_POR_BEATS = 2

/** Clasificación automática del tipo de entrada musical. */
export type TipoEntrada = 'dos_manos' | 'melodia_con_acordes' | 'solo_melodia'

/** Métricas cuantitativas de dificultad de una partitura (RF-02). */
export interface DiagnosticoDificultad {
  /** Número de compases. */
  compases: number
  /** Notas métricas (sin adornos). */
  notas: number
  /** Notas de adorno o apoyaturas detectadas. */
  adornos: number
  /** Promedio de notas sonando simultáneamente a lo largo de la pieza. */
  densidadArmonicaPromedio: number
  /** Máximo de notas sonando simultáneamente en un mismo instante. */
  densidadArmonicaMaxima: number
  /** Índice 0–100 de complejidad rítmica (rápidas, síncopas y puntillos). */
  complejidadRitmica: number
  /** Número de notas con duración de semicorchea o menor. */
  eventosRapidos: number
  /** Número de notas sincopadas. */
  sincopas: number
  /** Número de notas con duración con puntillo. */
  puntillosComplejos: number
  /** Máxima apertura simultánea dentro de una mano, en semitonos. */
  aperturaMaximaSemitonos: number
  /** Máximo salto entre eventos consecutivos de una misma mano, en semitonos. */
  saltoMaximoSemitonos: number
  /** Extensión total usada por la mano derecha, en semitonos. */
  extensionManoDerechaSemitonos: number
  /** Extensión total usada por la mano izquierda, en semitonos. */
  extensionManoIzquierdaSemitonos: number
  /** Número absoluto de alteraciones de la armadura. */
  alteracionesArmadura: number
  /** Tonalidad de referencia (la del primer compás). */
  tonalidad: string
  /** Tipo de partitura identificado automáticamente. */
  tipoEntrada: TipoEntrada
}

interface GrupoManoInicio {
  mano: Hand
  inicioAbsoluto: number
  eventos: NoteEvent[]
}

/**
 * Redondea una métrica decimal para mostrarla de forma estable en la interfaz.
 * @param valor Valor numérico.
 * @returns Valor redondeado a dos decimales.
 */
function redondear(valor: number): number {
  return Math.round(valor * FACTOR_REDONDEO) / FACTOR_REDONDEO
}

/**
 * Indica si una duración tiene puntillo simple.
 * @param duracionBeats Duración en negras.
 * @returns `true` si coincide con 0.75, 1.5 o 3 negras.
 */
function esPuntillo(duracionBeats: number): boolean {
  return DURACIONES_PUNTILLO_BEATS.some(
    (duracion) => Math.abs(duracion - duracionBeats) <= TOLERANCIA_METRICA_BEATS,
  )
}

/**
 * Indica si una nota empieza a contratiempo y cruza el siguiente pulso entero.
 * @param startBeat Inicio dentro del compás en negras.
 * @param durationBeats Duración en negras.
 * @returns `true` si la nota produce una síncopa.
 */
function esSincopa(startBeat: number, durationBeats: number): boolean {
  const pulsoRedondeado = Math.round(startBeat)
  const empiezaFueraDelPulso = Math.abs(startBeat - pulsoRedondeado) > TOLERANCIA_METRICA_BEATS
  if (!empiezaFueraDelPulso) return false
  const siguientePulso = Math.floor(startBeat) + 1
  return startBeat + durationBeats > siguientePulso + TOLERANCIA_METRICA_BEATS
}

/**
 * Agrupa eventos por mano e inicio absoluto para analizar aperturas y saltos.
 * @param compases Compases de la partitura.
 * @returns Grupos ordenados por inicio absoluto.
 */
function agruparPorManoEInicio(compases: Measure[]): GrupoManoInicio[] {
  const grupos = new Map<string, GrupoManoInicio>()
  let inicioCompas = 0

  for (const compas of compases) {
    for (const evento of compas.events) {
      if (evento.isGraceNote || evento.durationBeats <= 0) continue
      const inicioAbsoluto = inicioCompas + evento.startBeat
      const clave = `${evento.hand}:${Math.round(inicioAbsoluto / TOLERANCIA_METRICA_BEATS)}`
      const grupo = grupos.get(clave)
      if (grupo) grupo.eventos.push(evento)
      else grupos.set(clave, { mano: evento.hand, inicioAbsoluto, eventos: [evento] })
    }
    inicioCompas += beatsPorCompas(compas.timeSignature)
  }

  return Array.from(grupos.values()).sort((a, b) => a.inicioAbsoluto - b.inicioAbsoluto)
}

/**
 * Elige la nota representativa de un grupo simultáneo para medir saltos.
 * @param grupo Grupo de notas de una misma mano e inicio.
 * @returns La nota más aguda en la derecha y la más grave en la izquierda.
 */
function representanteDelGrupo(grupo: GrupoManoInicio): number {
  const alturas = grupo.eventos.map((evento) => evento.midi)
  return grupo.mano === 'right' ? Math.max(...alturas) : Math.min(...alturas)
}

/**
 * Calcula la densidad armónica promedio y máxima de un compás muestreando
 * el número de notas activas entre cada par de cambios de estado.
 * @param compas Compás a analizar.
 * @returns Promedio ponderado por duración, máximo simultáneo y duración del compás.
 */
function densidadDelCompas(compas: Measure): { promedio: number; maximo: number; beats: number } {
  const duracionCompas = beatsPorCompas(compas.timeSignature)
  if (duracionCompas <= 0) return { promedio: 0, maximo: 0, beats: 0 }

  const eventos = compas.events.filter(
    (evento) =>
      !evento.isGraceNote &&
      Number.isFinite(evento.startBeat) &&
      Number.isFinite(evento.durationBeats) &&
      evento.durationBeats > 0,
  )
  const cortes = new Set<number>([0, duracionCompas])
  for (const evento of eventos) {
    const inicio = Math.max(0, Math.min(duracionCompas, evento.startBeat))
    const fin = Math.max(0, Math.min(duracionCompas, evento.startBeat + evento.durationBeats))
    cortes.add(inicio)
    cortes.add(fin)
  }
  const ordenados = Array.from(cortes).sort((a, b) => a - b)

  let sumaPonderada = 0
  let maximo = 0
  for (let indice = 0; indice < ordenados.length - 1; indice += 1) {
    const inicioTramo = ordenados[indice]
    const finTramo = ordenados[indice + 1]
    if (finTramo - inicioTramo <= TOLERANCIA_METRICA_BEATS) continue
    const puntoMedio = (inicioTramo + finTramo) / PUNTO_MEDIO_POR_BEATS
    const activas = eventos.filter(
      (evento) =>
        evento.startBeat <= puntoMedio + TOLERANCIA_METRICA_BEATS &&
        evento.startBeat + evento.durationBeats > puntoMedio + TOLERANCIA_METRICA_BEATS,
    ).length
    maximo = Math.max(maximo, activas)
    sumaPonderada += activas * (finTramo - inicioTramo)
  }

  return {
    promedio: sumaPonderada / duracionCompas,
    maximo,
    beats: duracionCompas,
  }
}

/**
 * Diagnostica automáticamente la dificultad de una partitura según los cinco
 * factores de RF-02: densidad, ritmo, extensión/saltos, tonalidad y tipo de entrada.
 * @param score Partitura a analizar.
 * @returns Métricas agregadas antes o después de simplificar.
 */
export function diagnosticarDificultad(score: ScoreModel): DiagnosticoDificultad {
  let notas = 0
  let adornos = 0
  let eventosRapidos = 0
  let sincopas = 0
  let puntillosComplejos = 0
  let sumaPonderadaDensidad = 0
  let sumaBeats = 0
  let densidadMaxima = 0

  const extensiones: Record<Hand, { minimo: number; maximo: number } | null> = {
    right: null,
    left: null,
  }

  for (const compas of score.measures) {
    const densidad = densidadDelCompas(compas)
    sumaPonderadaDensidad += densidad.promedio * densidad.beats
    sumaBeats += densidad.beats
    densidadMaxima = Math.max(densidadMaxima, densidad.maximo)

    for (const evento of compas.events) {
      if (evento.isGraceNote) {
        adornos += 1
        continue
      }
      if (!Number.isFinite(evento.startBeat) || !Number.isFinite(evento.durationBeats)) continue
      if (evento.durationBeats <= 0) continue
      notas += 1
      if (evento.durationBeats <= UMBRAL_DURACION_RAPIDA_BEATS + TOLERANCIA_METRICA_BEATS) {
        eventosRapidos += 1
      }
      if (esSincopa(evento.startBeat, evento.durationBeats)) sincopas += 1
      if (esPuntillo(evento.durationBeats)) puntillosComplejos += 1

      const extension = extensiones[evento.hand]
      if (!extension) {
        extensiones[evento.hand] = { minimo: evento.midi, maximo: evento.midi }
      } else {
        extension.minimo = Math.min(extension.minimo, evento.midi)
        extension.maximo = Math.max(extension.maximo, evento.midi)
      }
    }
  }

  let aperturaMaxima = 0
  let saltoMaximo = 0
  const grupos = agruparPorManoEInicio(score.measures)
  const ultimoRepresentante: Record<Hand, number | null> = { right: null, left: null }

  for (const grupo of grupos) {
    const alturas = grupo.eventos.map((evento) => evento.midi)
    aperturaMaxima = Math.max(aperturaMaxima, Math.max(...alturas) - Math.min(...alturas))
    const representante = representanteDelGrupo(grupo)
    const anterior = ultimoRepresentante[grupo.mano]
    if (anterior !== null) {
      saltoMaximo = Math.max(saltoMaximo, Math.abs(representante - anterior))
    }
    ultimoRepresentante[grupo.mano] = representante
  }

  const proporcionRapidos = notas > 0 ? eventosRapidos / notas : 0
  const proporcionSincopas = notas > 0 ? sincopas / notas : 0
  const proporcionPuntillos = notas > 0 ? puntillosComplejos / notas : 0
  const complejidadRitmica = Math.round(
    (proporcionRapidos * PESO_EVENTOS_RAPIDOS +
      proporcionSincopas * PESO_SINCOPAS +
      proporcionPuntillos * PESO_PUNTILLOS) *
      ESCALA_COMPLEJIDAD_RITMICA,
  )

  const tieneDerecha = extensiones.right !== null
  const tieneIzquierda = extensiones.left !== null
  const tieneAcordes = score.measures.some((compas) => (compas.chords?.length ?? 0) > 0)
  let tipoEntrada: TipoEntrada
  if (tieneDerecha && tieneIzquierda) tipoEntrada = 'dos_manos'
  else if (tieneAcordes) tipoEntrada = 'melodia_con_acordes'
  else tipoEntrada = 'solo_melodia'

  const tonalidad = score.measures[0]?.keySignature ?? ARMADURA_DEFECTO
  const alteracionesArmadura = Math.abs(obtenerAlteracionesTonalidad(tonalidad))

  return {
    compases: score.measures.length,
    notas,
    adornos,
    densidadArmonicaPromedio: redondear(sumaBeats > 0 ? sumaPonderadaDensidad / sumaBeats : 0),
    densidadArmonicaMaxima: densidadMaxima,
    complejidadRitmica,
    eventosRapidos,
    sincopas,
    puntillosComplejos,
    aperturaMaximaSemitonos: aperturaMaxima,
    saltoMaximoSemitonos: saltoMaximo,
    extensionManoDerechaSemitonos: extensiones.right
      ? extensiones.right.maximo - extensiones.right.minimo
      : 0,
    extensionManoIzquierdaSemitonos: extensiones.left
      ? extensiones.left.maximo - extensiones.left.minimo
      : 0,
    alteracionesArmadura,
    tonalidad,
    tipoEntrada,
  }
}
