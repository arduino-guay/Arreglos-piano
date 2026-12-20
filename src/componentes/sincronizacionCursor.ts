import { BEATS_POR_REDONDA, TOLERANCIA_METRICA_BEATS } from '../modelo/constantes'

/** Interfaz mínima del iterador de OSMD necesaria para calcular sus pasos. */
export interface IteradorPasosCursor {
  readonly EndReached: boolean
  readonly CurrentSourceTimestamp: { readonly RealValue: number }
  moveToNextVisibleVoiceEntry: (soloNotas: boolean) => void
  clone: () => IteradorPasosCursor
}

/**
 * Convierte un timestamp de OSMD (redondas) a pulsos de negra del modelo.
 * @param realValue Valor `RealValue` de la fracción de OSMD.
 * @returns Posición equivalente en negras.
 */
export function convertirTimestampABeats(realValue: number): number {
  return realValue * BEATS_POR_REDONDA
}

/**
 * Recorre una copia del iterador de OSMD y obtiene el pulso de cada posición
 * alcanzable con `cursor.next()`.
 * @param iterador Iterador colocado al inicio de la partitura.
 * @returns Lista ordenada de posiciones en negras, una por paso del cursor.
 */
export function calcularPasosDelCursor(iterador: IteradorPasosCursor): number[] {
  const copia = iterador.clone()
  const pasos: number[] = []
  if (copia.EndReached) return pasos

  pasos.push(convertirTimestampABeats(copia.CurrentSourceTimestamp.RealValue))
  while (!copia.EndReached) {
    copia.moveToNextVisibleVoiceEntry(false)
    if (copia.EndReached) break
    pasos.push(convertirTimestampABeats(copia.CurrentSourceTimestamp.RealValue))
  }
  return pasos
}

/**
 * Busca el último paso del cursor cuyo inicio sea menor o igual al pulso actual.
 * @param pasos Posiciones de los pasos del cursor en negras.
 * @param beatObjetivo Posición actual de reproducción en negras.
 * @returns Índice del paso a mostrar; 0 si la lista está vacía o el pulso es anterior al primero.
 */
export function buscarIndicePaso(pasos: readonly number[], beatObjetivo: number): number {
  if (pasos.length === 0) return 0
  let bajo = 0
  let alto = pasos.length - 1
  let resultado = 0
  const limite = beatObjetivo + TOLERANCIA_METRICA_BEATS

  while (bajo <= alto) {
    const medio = Math.floor((bajo + alto) / 2)
    if (pasos[medio] <= limite) {
      resultado = medio
      bajo = medio + 1
    } else {
      alto = medio - 1
    }
  }
  return resultado
}
