import { Chord, Interval, Key, Note } from 'tonal'
import { NOMBRES_SOSTENIDOS_POR_SEMITONO, SEMITONOS_POR_OCTAVA } from '../modelo/constantes'
import { alturaDesdeMidi, formatearAltura } from '../modelo/notas'

const SUFIJO_MENOR = 'm'
const NOTAS_CON_BEMOL = 'b'
const NOTAS_CON_SOSTENIDO = '#'
const CANTIDAD_MINIMA_CLASES_ACORDE = 2

/** Información de un cifrado interpretada con `tonal`. */
export interface AcordeTonal {
  /** Símbolo canónico devuelto por `tonal`. */
  simbolo: string
  /** Nota tónica del acorde. */
  tonica: string
  /** Clases de altura que componen el acorde. */
  notas: string[]
}

/**
 * Normaliza un número entero al rango de clases de altura [0, 12).
 * @param semitono Número entero de semitonos.
 * @returns Semitono equivalente dentro de una octava.
 */
function normalizarSemitono(semitono: number): number {
  return ((semitono % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
}

/**
 * Descompone una tonalidad del modelo en tónica y modo.
 * @param tonalidad Nombre como `C`, `Bb` o `F#m`.
 * @returns Tónica sin sufijo y si el modo es menor.
 */
function descomponerTonalidad(tonalidad: string): { tonica: string; esMenor: boolean } {
  const texto = tonalidad.trim()
  const esMenor = texto.endsWith(SUFIJO_MENOR)
  return {
    tonica: esMenor ? texto.slice(0, -SUFIJO_MENOR.length) : texto,
    esMenor,
  }
}

/**
 * Devuelve la clase de altura (`C`, `Db`, etc.) de un número MIDI usando `tonal`.
 * @param midi Número MIDI.
 * @returns Clase de altura sin octava.
 */
export function claseAlturaDesdeMidi(midi: number): string {
  const nombre = Note.fromMidi(midi)
  if (nombre) {
    const info = Note.get(nombre)
    if (!info.empty) return info.pc
  }
  return NOMBRES_SOSTENIDOS_POR_SEMITONO[normalizarSemitono(midi)]
}

/**
 * Convierte una clase de altura en su semitono dentro de la octava.
 * @param clase Clase de altura reconocida por `tonal` (por ejemplo `F#`).
 * @returns Semitono entre 0 y 11, o 0 si no se reconoce.
 */
export function semitonoDesdeClaseAltura(clase: string): number {
  const info = Note.get(clase)
  return info.empty ? 0 : info.chroma
}

/**
 * Obtiene la escala diatónica natural de una tonalidad del modelo.
 * @param tonalidad Nombre como `C`, `Bb` o `F#m`.
 * @returns Notas de la escala en orden ascendente; vacío si no se reconoce.
 */
export function obtenerEscalaTonalidad(tonalidad: string): string[] {
  const { tonica, esMenor } = descomponerTonalidad(tonalidad)
  if (!tonica) return []
  try {
    if (esMenor) {
      const datos = Key.minorKey(tonica)
      const escala = datos.natural?.scale
      return Array.isArray(escala) ? [...escala] : []
    }
    const datos = Key.majorKey(tonica)
    return Array.isArray(datos.scale) ? [...datos.scale] : []
  } catch {
    return []
  }
}

/**
 * Obtiene las tríadas diatónicas de una tonalidad usando `Key` de `tonal`.
 * En menor se usan las tríadas del modo natural (i, ii°, III, iv, v, VI, VII).
 * @param tonalidad Nombre como `C`, `Bb` o `F#m`.
 * @returns Símbolos de las siete tríadas en orden de grado; vacío si no se reconoce.
 */
export function obtenerAcordesDiatonicos(tonalidad: string): string[] {
  const { tonica, esMenor } = descomponerTonalidad(tonalidad)
  if (!tonica) return []
  try {
    const triadas = esMenor
      ? Key.minorKey(tonica).natural?.triads
      : Key.majorKey(tonica).triads
    return Array.isArray(triadas) ? [...triadas] : []
  } catch {
    return []
  }
}

/**
 * Devuelve el número de alteraciones con signo de una armadura usando `Key` de `tonal`.
 * @param tonalidad Nombre como `Bb` (-2) o `F#m` (+3).
 * @returns Alteraciones positivas para sostenidos y negativas para bemoles.
 */
export function obtenerAlteracionesTonalidad(tonalidad: string): number {
  const { tonica, esMenor } = descomponerTonalidad(tonalidad)
  if (!tonica) return 0
  try {
    const datos = esMenor ? Key.minorKey(tonica) : Key.majorKey(tonica)
    const firma = datos.keySignature ?? ''
    if (firma.startsWith(NOTAS_CON_BEMOL)) return -firma.length
    if (firma.startsWith(NOTAS_CON_SOSTENIDO)) return firma.length
    return 0
  } catch {
    return 0
  }
}

/**
 * Calcula la distancia en semitonos entre dos notas usando `Interval` de `tonal`.
 * @param notaA Primera nota con octava, por ejemplo `C4`.
 * @param notaB Segunda nota con octava.
 * @returns Distancia absoluta en semitonos.
 */
export function distanciaSemitonos(notaA: string, notaB: string): number {
  const intervalo = Interval.distance(notaA, notaB)
  const semitonos = Interval.semitones(intervalo)
  return semitonos === null ? 0 : Math.abs(semitonos)
}

/**
 * Transpone un nombre de nota mediante `Note.transpose` de `tonal`.
 * @param nombreNota Nombre con octava, por ejemplo `C4`.
 * @param intervalo Intervalo tonal, por ejemplo `P5` o `2M`.
 * @returns Nombre transpuesto; si el intervalo no es válido devuelve la nota original.
 */
export function transponerNota(nombreNota: string, intervalo: string): string {
  return Note.transpose(nombreNota, intervalo) ?? nombreNota
}

/**
 * Interpreta un cifrado americano con `Chord.get` y valida que tenga notas.
 * @param simbolo Cifrado como `C`, `Am7` o `F/A`.
 * @returns Tónica y notas del acorde, o `null` si `tonal` no lo reconoce.
 */
export function obtenerAcordeTonal(simbolo: string): AcordeTonal | null {
  const acorde = Chord.get(simbolo)
  if (acorde.empty || acorde.notes.length === 0) return null
  return {
    simbolo: acorde.symbol || simbolo,
    tonica: acorde.tonic || acorde.notes[0],
    notas: [...acorde.notes],
  }
}

/**
 * Valida un cifrado escrito a mano y lo devuelve con la grafía canónica de `tonal`.
 * @param texto Cifrado introducido por el usuario, por ejemplo `am` o `G7`.
 * @returns Símbolo canónico como `Am` o `G7`, o `null` si está vacío o no se reconoce.
 */
export function normalizarSimboloAcorde(texto: string): string | null {
  const limpio = texto.trim()
  if (!limpio) return null
  return obtenerAcordeTonal(limpio)?.simbolo ?? null
}

/**
 * Detecta el acorde formado por un grupo de alturas MIDI mediante `Chord.detect`.
 * @param midis Alturas MIDI del grupo.
 * @returns Cifrado detectado con notas validadas, o `null` si no hay acorde.
 */
export function detectarAcorde(midis: readonly number[]): string | null {
  const clases = Array.from(new Set(midis.map(claseAlturaDesdeMidi)))
  if (clases.length < CANTIDAD_MINIMA_CLASES_ACORDE) return null
  for (const simbolo of Chord.detect(clases)) {
    if (obtenerAcordeTonal(simbolo)) return simbolo
  }
  return null
}

/**
 * Construye el nombre de altura de un MIDI con ortografía coherente con la tonalidad.
 * En armaduras con sostenidos convierte los bemoles por defecto de `tonal` con `Note.enharmonic`.
 * @param midi Número MIDI.
 * @param tonalidad Tonalidad del compás, por ejemplo `D` o `Bb`.
 * @returns Nombre con octava, por ejemplo `C#4` o `Bb3`.
 */
export function nombreNotaDesdeMidi(midi: number, tonalidad: string = ''): string {
  const base = Note.fromMidi(midi)
  if (!base) {
    const altura = alturaDesdeMidi(midi)
    return formatearAltura(altura.paso, altura.alteracion, altura.octava)
  }
  const alteraciones = obtenerAlteracionesTonalidad(tonalidad)
  const info = Note.get(base)
  if (alteraciones > 0 && info.pc.includes(NOTAS_CON_BEMOL)) {
    const objetivo = NOMBRES_SOSTENIDOS_POR_SEMITONO[normalizarSemitono(midi)]
    return Note.enharmonic(base, objetivo) || base
  }
  return base
}
