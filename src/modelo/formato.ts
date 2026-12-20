import { DIGITOS_SEGUNDOS, SEGUNDOS_POR_MINUTO } from './constantes'

/**
 * Formatea una duración en segundos como `m:ss`.
 * @param segundos Duración total en segundos.
 * @returns Texto de duración legible.
 */
export function formatearDuracion(segundos: number): string {
  const minutos = Math.floor(segundos / SEGUNDOS_POR_MINUTO)
  const resto = Math.floor(segundos % SEGUNDOS_POR_MINUTO)
  return `${minutos}:${String(resto).padStart(DIGITOS_SEGUNDOS, '0')}`
}
