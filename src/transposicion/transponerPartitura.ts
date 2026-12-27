import { nombreNotaDesdeMidi } from '../armonia/analisisTonal'
import { ARMADURA_DEFECTO } from '../modelo/constantes'
import type { ScoreModel } from '../modelo/tipos'
import { clonarPartitura } from '../simplificacion/utilidades'
import { transponerSimboloAcorde, transponerTonalidad } from './transposicionTonal'

/**
 * Transpone la partitura completa: alturas MIDI, grafías de notas, armaduras
 * de cada compás y cifrados de acordes.
 * @param partitura Partitura original; no se muta.
 * @param semitonos Semitonos a subir (positivos) o bajar (negativos).
 * @returns Copia de la partitura transpuesta.
 */
export function transponerPartitura(partitura: ScoreModel, semitonos: number): ScoreModel {
  if (semitonos === 0) return clonarPartitura(partitura)
  return {
    ...partitura,
    measures: partitura.measures.map((compas) => {
      const tonalidad = transponerTonalidad(compas.keySignature, semitonos)
      const chords = compas.chords?.map((acorde) => ({
        ...acorde,
        symbol: transponerSimboloAcorde(acorde.symbol, semitonos, tonalidad),
      }))
      return {
        ...compas,
        keySignature: tonalidad,
        events: compas.events.map((evento) => {
          const midi = evento.midi + semitonos
          return { ...evento, midi, pitchName: nombreNotaDesdeMidi(midi, tonalidad) }
        }),
        ...(chords ? { chords } : {}),
      }
    }),
  }
}

/**
 * Transpone una selección manual de cifrado por índice de compás para que siga
 * apuntando a los mismos acordes tras cambiar la transposición de la partitura.
 * @param partitura Partitura en su tonalidad actual (antes del nuevo desplazamiento).
 * @param seleccion Cifrado elegido a mano por índice de compás.
 * @param semitonos Desplazamiento adicional a aplicar.
 * @returns Nueva selección con los símbolos transpuestos.
 */
export function transponerSeleccionCifrado(
  partitura: ScoreModel,
  seleccion: Readonly<Record<number, string>>,
  semitonos: number,
): Record<number, string> {
  if (semitonos === 0) return { ...seleccion }
  const resultado: Record<number, string> = {}
  for (const [clave, simbolo] of Object.entries(seleccion)) {
    const indice = Number(clave)
    const compas = partitura.measures[indice]
    const tonalidad = compas
      ? transponerTonalidad(compas.keySignature || ARMADURA_DEFECTO, semitonos)
      : ARMADURA_DEFECTO
    resultado[indice] = transponerSimboloAcorde(simbolo, semitonos, tonalidad)
  }
  return resultado
}
