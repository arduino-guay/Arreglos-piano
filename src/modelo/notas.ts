import {
  ARMADURA_DEFECTO,
  BEATS_POR_REDONDA,
  CINCOS_MAXIMOS,
  CINCOS_MINIMOS,
  DESPLAZAMIENTO_CINCOS,
  DESPLAZAMIENTO_OCTAVA_MIDI,
  NOMBRES_SOSTENIDOS_POR_SEMITONO,
  SEMITONOS_POR_OCTAVA,
  SEMITONOS_POR_PASO,
  TONALIDADES_MAYORES_POR_CINCOS,
  TONALIDADES_MENORES_POR_CINCOS,
} from './constantes'
import type { Measure } from './tipos'

export interface AlturaMusicXml {
  paso: string
  alteracion: number
  octava: number
}

/**
 * Convierte paso, alteración y octava MusicXML a altura MIDI.
 * @param paso Letra de nota (`C`..`B`).
 * @param alteracion Semitonos de alteración (sostenidos positivos, bemoles negativos).
 * @param octava Octava científica MusicXML.
 * @returns Número MIDI resultante.
 */
export function midiDesdeAltura(paso: string, alteracion: number, octava: number): number {
  const semitono = SEMITONOS_POR_PASO[paso]
  if (semitono === undefined) {
    throw new Error(`Paso de nota desconocido: ${paso}`)
  }
  return (octava + DESPLAZAMIENTO_OCTAVA_MIDI) * SEMITONOS_POR_OCTAVA + semitono + alteracion
}

/**
 * Devuelve el texto de alteración para un número entero de semitonos.
 * @param alteracion Semitonos de alteración.
 * @returns Cadena con `#` o `b` repetidos, o cadena vacía si no hay alteración.
 */
export function formatearAlteracion(alteracion: number): string {
  if (alteracion === 0) return ''
  const simbolo = alteracion > 0 ? '#' : 'b'
  return simbolo.repeat(Math.abs(alteracion))
}

/**
 * Construye el nombre de altura con octava, por ejemplo `F#4`.
 * @param paso Letra de nota.
 * @param alteracion Semitonos de alteración.
 * @param octava Octava científica.
 * @returns Nombre de altura listo para el modelo.
 */
export function formatearAltura(paso: string, alteracion: number, octava: number): string {
  return `${paso}${formatearAlteracion(alteracion)}${octava}`
}

/**
 * Interpreta un nombre de altura del modelo y lo descompone en partes MusicXML.
 * @param pitchName Nombre como `C4`, `Bb3` o `F##5`.
 * @returns Paso, alteración y octava; si no encaja devuelve `null`.
 */
export function parsearAltura(pitchName: string): AlturaMusicXml | null {
  const coincidencia = /^([A-G])(#{1,2}|b{1,2})?(-?\d+)$/.exec(pitchName)
  if (!coincidencia) return null
  const [, paso, alteracionTexto = '', octavaTexto] = coincidencia
  const alteracion = alteracionTexto.length
    ? (alteracionTexto[0] === '#' ? 1 : -1) * alteracionTexto.length
    : 0
  return { paso, alteracion, octava: Number(octavaTexto) }
}

/**
 * Reconstruye una altura MusicXML a partir de un número MIDI usando sostenidos.
 * @param midi Número MIDI.
 * @returns Paso, alteración y octava equivalentes.
 */
export function alturaDesdeMidi(midi: number): AlturaMusicXml {
  const indice = ((midi % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
  const octava = Math.floor(midi / SEMITONOS_POR_OCTAVA) - DESPLAZAMIENTO_OCTAVA_MIDI
  const nombre = NOMBRES_SOSTENIDOS_POR_SEMITONO[indice]
  const alteracion = nombre.length > 1 ? 1 : 0
  return { paso: nombre[0], alteracion, octava }
}

/**
 * Calcula los pulsos de negra que dura un compás según su indicación.
 * @param indicacionCompas [numerador, denominador].
 * @returns Duración total del compás en negras.
 */
export function beatsPorCompas(indicacionCompas: [number, number]): number {
  const [numerador, denominador] = indicacionCompas
  return (numerador * BEATS_POR_REDONDA) / denominador
}

/**
 * Calcula la duración real en negras de un compás.
 * Usa `durationBeats` cuando el compás está incompleto (por ejemplo una anacrusa)
 * y, si no se informa, la duración completa de su indicación de compás.
 * @param compas Compás a medir.
 * @returns Duración del compás en negras.
 */
export function duracionCompas(compas: Measure): number {
  return compas.durationBeats ?? beatsPorCompas(compas.timeSignature)
}

/**
 * Obtiene el nombre de tonalidad a partir de los quintos de la armadura.
 * @param cincos Número de quintos (-7 a +7).
 * @param modo Modo MusicXML (`major`, `minor`, etc.).
 * @returns Nombre de tonalidad del modelo, por ejemplo `Eb` o `F#m`.
 */
export function tonalidadDesdeCincos(cincos: number, modo?: string): string {
  const indice = Math.max(CINCOS_MINIMOS, Math.min(CINCOS_MAXIMOS, cincos)) + DESPLAZAMIENTO_CINCOS
  if (modo?.toLowerCase().startsWith('minor')) {
    return TONALIDADES_MENORES_POR_CINCOS[indice]
  }
  return TONALIDADES_MAYORES_POR_CINCOS[indice]
}

/**
 * Obtiene los quintos de armadura a partir del nombre de tonalidad del modelo.
 * @param tonalidad Nombre como `C`, `Bb`, `F#m` o `Am`.
 * @returns Número de quintos entre -7 y +7; si no se reconoce devuelve 0.
 */
export function cincosDesdeTonalidad(tonalidad: string): number {
  const esMenor = tonalidad.endsWith('m')
  const lista = esMenor ? TONALIDADES_MENORES_POR_CINCOS : TONALIDADES_MAYORES_POR_CINCOS
  const indice = lista.indexOf(tonalidad)
  if (indice === -1) {
    return TONALIDADES_MAYORES_POR_CINCOS.indexOf(ARMADURA_DEFECTO) - DESPLAZAMIENTO_CINCOS
  }
  return indice - DESPLAZAMIENTO_CINCOS
}
