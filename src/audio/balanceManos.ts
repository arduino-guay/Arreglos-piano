import { BALANCE_MANOS_MAXIMO, BALANCE_MANOS_MINIMO } from '../modelo/constantes'
import type { Hand } from '../modelo/tipos'

/**
 * Calcula el factor de volumen (0 a 1) de una mano según el balance entre manos.
 * Un balance negativo (izquierda en la interfaz) favorece a la mano izquierda y
 * uno positivo a la derecha: la mano favorecida mantiene el volumen nominal y
 * la otra se atenúa linealmente hasta silenciarse en el extremo.
 * @param mano Mano cuyo factor se calcula.
 * @param balance Posición del balance entre `BALANCE_MANOS_MINIMO` y `BALANCE_MANOS_MAXIMO`.
 * @returns Factor multiplicativo entre 0 (silencio) y 1 (volumen nominal).
 */
export function factorVolumenMano(mano: Hand, balance: number): number {
  const acotado = Math.min(BALANCE_MANOS_MAXIMO, Math.max(BALANCE_MANOS_MINIMO, balance))
  const penalizacion = mano === 'left' ? Math.max(0, acotado) : Math.max(0, -acotado)
  return 1 - penalizacion / BALANCE_MANOS_MAXIMO
}
