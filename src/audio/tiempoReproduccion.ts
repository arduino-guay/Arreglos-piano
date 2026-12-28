import {
  TEMPO_DEFECTO_BPM,
  TEMPO_REPRODUCCION_MAXIMO_BPM,
  TEMPO_REPRODUCCION_MINIMO_BPM,
} from '../modelo/constantes'

/**
 * Acota y redondea un tempo de reproducción a los límites normales del metrónomo.
 * @param bpm Tempo deseado en pulsos por minuto.
 * @returns Tempo entero dentro de `TEMPO_REPRODUCCION_MINIMO_BPM` y `TEMPO_REPRODUCCION_MAXIMO_BPM`.
 */
export function acotarTempoReproduccion(bpm: number): number {
  return Math.min(
    TEMPO_REPRODUCCION_MAXIMO_BPM,
    Math.max(TEMPO_REPRODUCCION_MINIMO_BPM, Math.round(bpm)),
  )
}

/**
 * Convierte el tempo de reproducción en el factor de velocidad que espera el
 * motor (1 = tempo original de la partitura), sin alterar la afinación.
 * @param bpm Tempo de reproducción elegido, en pulsos por minuto.
 * @param tempoPartituraBpm Tempo indicado en la partitura; si no es positivo se usa el tempo por defecto.
 * @returns Factor multiplicativo de velocidad (> 0).
 */
export function factorVelocidadDesdeTempo(bpm: number, tempoPartituraBpm: number): number {
  const tempoBase = tempoPartituraBpm > 0 ? tempoPartituraBpm : TEMPO_DEFECTO_BPM
  return acotarTempoReproduccion(bpm) / tempoBase
}
