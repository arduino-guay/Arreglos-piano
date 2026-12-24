import { Note } from 'tonal'
import { obtenerAlteracionesTonalidad, nombreNotaDesdeMidi } from '../armonia/analisisTonal'
import { MIDI_DO_CENTRAL, SEMITONOS_POR_OCTAVA } from '../modelo/constantes'

const SUFIJO_MENOR = 'm'
const SEPARADOR_BAJO = '/'
const PATRON_ACORDE = /^([A-G](?:#{1,2}|b{1,2})?)(.*)$/

/**
 * Grafías candidatas de tónica para cada semitono de la octava.
 * Se descartan las que exceden ampliamente las siete alteraciones.
 */
const CANDIDATOS_TONICA_POR_SEMITONO: readonly (readonly string[])[] = [
  ['C'],
  ['C#', 'Db'],
  ['D'],
  ['D#', 'Eb'],
  ['E'],
  ['F'],
  ['F#', 'Gb'],
  ['G'],
  ['G#', 'Ab'],
  ['A'],
  ['A#', 'Bb'],
  ['B'],
]

/**
 * Normaliza un semitono al intervalo [0, 12).
 * @param semitono Valor entero.
 * @returns Semitono equivalente dentro de una octava.
 */
function normalizarSemitono(semitono: number): number {
  return ((semitono % SEMITONOS_POR_OCTAVA) + SEMITONOS_POR_OCTAVA) % SEMITONOS_POR_OCTAVA
}

/**
 * Elige la grafía con menos alteraciones entre varias tonalidades candidatas.
 * En empate prefiere sostenidos al subir y bemoles al bajar.
 * @param candidatas Nombres de tonalidad equivalentes.
 * @param semitonos Desplazamiento aplicado (define el desempate).
 * @returns Tonalidad con menor número absoluto de alteraciones.
 */
function elegirTonalidadMasSencilla(candidatas: readonly string[], semitonos: number): string {
  const prefiereSostenidos = semitonos > 0
  const evaluadas = candidatas.map((nombre) => {
    const alteraciones = obtenerAlteracionesTonalidad(nombre)
    return {
      nombre,
      coste: Math.abs(alteraciones),
      coincidePreferencia: prefiereSostenidos ? alteraciones >= 0 : alteraciones <= 0,
    }
  })
  evaluadas.sort(
    (a, b) =>
      a.coste - b.coste || Number(b.coincidePreferencia) - Number(a.coincidePreferencia),
  )
  return evaluadas[0].nombre
}

/**
 * Transpone una tonalidad del modelo al desplazamiento indicado, escogiendo la
 * armadura enarmónica con menos teclas negras.
 * @param tonalidad Tonalidad original, por ejemplo `C`, `Bb` o `F#m`.
 * @param semitonos Semitonos a subir (positivos) o bajar (negativos).
 * @returns Tonalidad resultante; conserva la original si no se reconoce o no hay desplazamiento.
 */
export function transponerTonalidad(tonalidad: string, semitonos: number): string {
  if (semitonos === 0) return tonalidad
  const esMenor = tonalidad.endsWith(SUFIJO_MENOR)
  const tonica = esMenor ? tonalidad.slice(0, -SUFIJO_MENOR.length) : tonalidad
  const info = Note.get(tonica)
  if (info.empty) return tonalidad
  const indice = normalizarSemitono(info.chroma + semitonos)
  const candidatas = CANDIDATOS_TONICA_POR_SEMITONO[indice].map(
    (candidata) => `${candidata}${esMenor ? SUFIJO_MENOR : ''}`,
  )
  return elegirTonalidadMasSencilla(candidatas, semitonos)
}

/**
 * Transpone una clase de altura (sin octava) con la ortografía de la tonalidad objetivo.
 * @param clase Clase de altura reconocida por `tonal`, por ejemplo `C#` o `Bb`.
 * @param semitonos Semitonos a aplicar.
 * @param tonalidadObjetivo Tonalidad que decide sostenidos o bemoles.
 * @returns Clase de altura transpuesta; devuelve la original si no se reconoce.
 */
function transponerClaseAltura(clase: string, semitonos: number, tonalidadObjetivo: string): string {
  const info = Note.get(clase)
  if (info.empty) return clase
  const midi = MIDI_DO_CENTRAL + normalizarSemitono(info.chroma + semitonos)
  const nombre = nombreNotaDesdeMidi(midi, tonalidadObjetivo)
  return Note.get(nombre).pc || nombre
}

/**
 * Transpone un cifrado americano, incluida su tónica y su bajo invertido.
 * @param simbolo Cifrado como `C`, `Am7`, `F/A` o `Bbm7b5/Eb`.
 * @param semitonos Semitonos a aplicar.
 * @param tonalidadObjetivo Tonalidad que decide la ortografía enarmónica.
 * @returns Cifrado transpuesto; devuelve el original si no se reconoce.
 */
export function transponerSimboloAcorde(
  simbolo: string,
  semitonos: number,
  tonalidadObjetivo: string,
): string {
  if (semitonos === 0) return simbolo
  const [cuerpo, bajo] = simbolo.split(SEPARADOR_BAJO)
  const coincidencia = PATRON_ACORDE.exec(cuerpo)
  if (!coincidencia) return simbolo
  const [, tonica, sufijo] = coincidencia
  const nuevaTonica = transponerClaseAltura(tonica, semitonos, tonalidadObjetivo)
  if (!bajo) return `${nuevaTonica}${sufijo}`
  const nuevoBajo = transponerClaseAltura(bajo, semitonos, tonalidadObjetivo)
  return `${nuevaTonica}${sufijo}${SEPARADOR_BAJO}${nuevoBajo}`
}
