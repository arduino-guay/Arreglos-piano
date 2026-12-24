import type { ScoreModel } from '../modelo/tipos'
import { clonarPartitura } from './utilidades'

/**
 * Regla pura que elimina adornos del modelo: apoyaturas y notas de gracia
 * (`isGraceNote`). Las marcas de trino o mordente no son eventos separados
 * en el modelo, por lo que desaparecen junto con la nota de adorno asociada.
 * @param score Partitura original.
 * @returns Copia de la partitura sin notas de adorno; la entrada no se muta.
 */
export function removeOrnaments(score: ScoreModel): ScoreModel {
  const copia = clonarPartitura(score)
  return {
    ...copia,
    measures: copia.measures.map((compas) => ({
      ...compas,
      events: compas.events.filter((evento) => !evento.isGraceNote),
    })),
  }
}
