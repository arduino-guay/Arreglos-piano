import { clavePosicion } from '../simplificacion/utilidades'
import type { NoteEvent, ScoreModel } from '../modelo/tipos'

interface ResumenVoz {
  voz: number
  sumaAlturas: number
  cantidad: number
  alturaMaxima: number
}

/**
 * Quita la marca de melodía de una copia de un evento.
 * @param evento Evento original.
 * @returns Copia sin la propiedad `isMelody`.
 */
function sinMarcaMelodia(evento: NoteEvent): NoteEvent {
  const copia = { ...evento }
  if (copia.isMelody !== undefined) delete copia.isMelody
  return copia
}

/**
 * Elige la voz melódica dominante de una mano: la de mayor altura media,
 * desempatando por altura máxima y luego por número de voz.
 * @param eventos Eventos métricos de la mano.
 * @returns Número de voz dominante o `null` si no hay eventos.
 */
function elegirVozDominante(eventos: NoteEvent[]): number | null {
  const resumen = new Map<number, ResumenVoz>()
  for (const evento of eventos) {
    const actual = resumen.get(evento.voice)
    if (actual) {
      actual.sumaAlturas += evento.midi
      actual.cantidad += 1
      actual.alturaMaxima = Math.max(actual.alturaMaxima, evento.midi)
    } else {
      resumen.set(evento.voice, {
        voz: evento.voice,
        sumaAlturas: evento.midi,
        cantidad: 1,
        alturaMaxima: evento.midi,
      })
    }
  }

  let mejor: ResumenVoz | null = null
  for (const candidato of resumen.values()) {
    if (!mejor) {
      mejor = candidato
      continue
    }
    const mediaCandidato = candidato.sumaAlturas / candidato.cantidad
    const mediaMejor = mejor.sumaAlturas / mejor.cantidad
    if (
      mediaCandidato > mediaMejor ||
      (mediaCandidato === mediaMejor && candidato.alturaMaxima > mejor.alturaMaxima) ||
      (mediaCandidato === mediaMejor &&
        candidato.alturaMaxima === mejor.alturaMaxima &&
        candidato.voz < mejor.voz)
    ) {
      mejor = candidato
    }
  }
  return mejor ? mejor.voz : null
}

/**
 * Marca la línea melódica principal: la nota más aguda de la voz dominante
 * de la mano derecha en cada inicio de pulso. Si no hay mano derecha, usa
 * la mano izquierda como respaldo. Es una función pura: devuelve copia.
 * @param score Partitura a etiquetar.
 * @returns Copia de la partitura con `isMelody` en la melodía principal.
 */
export function tagMelody(score: ScoreModel): ScoreModel {
  return {
    ...score,
    measures: score.measures.map((compas) => {
      const eventos = compas.events.map(sinMarcaMelodia)
      const metricos = eventos.filter((evento) => !evento.isGraceNote)
      if (metricos.length === 0) return { ...compas, events: eventos }

      const derecha = metricos.filter((evento) => evento.hand === 'right')
      const candidatos = derecha.length > 0 ? derecha : metricos
      const vozDominante = elegirVozDominante(candidatos)
      if (vozDominante === null) return { ...compas, events: eventos }

      const manoDominante = candidatos[0].hand
      const mejoresPorInicio = new Map<string, NoteEvent>()
      for (const evento of candidatos) {
        if (evento.voice !== vozDominante) continue
        const clave = clavePosicion(evento.startBeat)
        const actual = mejoresPorInicio.get(clave)
        if (
          !actual ||
          evento.midi > actual.midi ||
          (evento.midi === actual.midi && evento.voice < actual.voice)
        ) {
          mejoresPorInicio.set(clave, evento)
        }
      }

      const idsMelodia = new Set<string>()
      for (const evento of mejoresPorInicio.values()) {
        if (evento.hand === manoDominante) idsMelodia.add(evento.id)
      }

      // En caso de empate de altura en un mismo inicio se conserva el primer evento.
      const vistoPorInicio = new Map<string, string>()
      const idsFinales = new Set<string>()
      for (const evento of candidatos) {
        if (!idsMelodia.has(evento.id)) continue
        const clave = clavePosicion(evento.startBeat)
        if (!vistoPorInicio.has(clave)) {
          vistoPorInicio.set(clave, evento.id)
          idsFinales.add(evento.id)
        }
      }
      return {
        ...compas,
        events: eventos.map((evento) =>
          idsFinales.has(evento.id) ? { ...evento, isMelody: true } : evento,
        ),
      }
    }),
  }
}
