import { nombreNotaDesdeMidi } from '../armonia/analisisTonal'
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
