import { nombreNotaDesdeMidi } from '../armonia/analisisTonal'
import { SEMITONOS_POR_OCTAVA } from '../modelo/constantes'
import type { Hand, Measure, NoteEvent, ScoreModel } from '../modelo/tipos'
import { clavePosicion, clonarPartitura } from './utilidades'

const MAXIMO_AJUSTES_OCTAVA = 8

/** Opciones de la regla de reducción de extensión y saltos por mano. */
export interface OpcionesExtensionMano {
  /** Apertura máxima permitida en la mano derecha (`0` sin límite). */
  extensionMaximaManoDerechaSemitonos: number
  /** Apertura máxima permitida en la mano izquierda (`0` sin límite). */
  extensionMaximaManoIzquierdaSemitonos: number
  /** Distancia máxima entre eventos consecutivos de la mano derecha (`0` sin límite). */
  saltoMaximoManoDerechaSemitonos: number
  /** Distancia máxima entre eventos consecutivos de la mano izquierda (`0` sin límite). */
  saltoMaximoManoIzquierdaSemitonos: number
  /** Tesitura opcional [mínimo, máximo] en MIDI para la mano derecha. */
  ambitoManoDerecha?: readonly [number, number]
  /** Tesitura opcional [mínimo, máximo] en MIDI para la mano izquierda. */
  ambitoManoIzquierda?: readonly [number, number]
  /** No transponer notas marcadas como melodía. */
  respetarMelodia: boolean
}

export const OPCIONES_EXTENSION_MANO_DEFECTO: OpcionesExtensionMano = {
  extensionMaximaManoDerechaSemitonos: 0,
  extensionMaximaManoIzquierdaSemitonos: 0,
  saltoMaximoManoDerechaSemitonos: 0,
  saltoMaximoManoIzquierdaSemitonos: 0,
  respetarMelodia: true,
}

interface GrupoOnsetMano {
  inicio: number
  eventos: NoteEvent[]
}

interface EstadoMano {
  representantePrevio: number | null
}

/**
 * Actualiza altura MIDI y nombre enarmónico de un evento, coherente con la armadura.
 * @param evento Evento a modificar.
 * @param midiNuevo Nueva altura MIDI.
 * @param tonalidad Armadura del compás.
 */
function ajustarAltura(evento: NoteEvent, midiNuevo: number, tonalidad: string): void {
  evento.midi = midiNuevo
  evento.pitchName = nombreNotaDesdeMidi(midiNuevo, tonalidad)
}

/**
 * Agrupa por inicio los eventos métricos de una mano dentro de un compás.
 * @param compas Compás analizado.
 * @param mano Mano a filtrar.
 * @returns Grupos ordenados cronológicamente.
 */
function agruparGruposMano(compas: Measure, mano: Hand): GrupoOnsetMano[] {
  const mapa = new Map<string, GrupoOnsetMano>()
  for (const evento of compas.events) {
    if (evento.hand !== mano || evento.isGraceNote) continue
    const clave = clavePosicion(evento.startBeat)
    const grupo = mapa.get(clave)
    if (grupo) grupo.eventos.push(evento)
    else mapa.set(clave, { inicio: evento.startBeat, eventos: [evento] })
  }
  return Array.from(mapa.values()).sort((a, b) => a.inicio - b.inicio)
}

/**
 * Elige la nota representativa del grupo: melodía o nota más aguda en derecha,
 * melodía o bajo en izquierda.
 * @param grupo Grupo de notas simultáneas.
 * @param mano Mano del grupo.
 * @returns Evento representativo.
 */
function elegirRepresentante(grupo: NoteEvent[], mano: Hand): NoteEvent {
  return grupo.reduce((mejor, actual) => {
    const prioridadActual = Number(Boolean(actual.isMelody))
    const prioridadMejor = Number(Boolean(mejor.isMelody))
    if (prioridadActual !== prioridadMejor) return actual.isMelody ? actual : mejor
    if (mano === 'right') return actual.midi > mejor.midi ? actual : mejor
    return actual.midi < mejor.midi ? actual : mejor
  })
}

/**
 * Sitúa las notas en la tesitura configurada transponiéndolas por octavas.
 * @param grupo Notas simultáneas de una mano.
 * @param ambito Rango MIDI permitido o `undefined`.
 * @param respetarMelodia Si debe ignorar las notas marcadas como melodía.
 * @param tonalidad Armadura para el nombre enarmónico.
 * @returns `true` si alguna nota cambió de altura.
 */
function limitarAmbito(
  grupo: NoteEvent[],
  ambito: readonly [number, number] | undefined,
  respetarMelodia: boolean,
  tonalidad: string,
): boolean {
  if (!ambito) return false
  const [minimo, maximo] = ambito
  let huboCambio = false

  for (const evento of grupo) {
    if (respetarMelodia && evento.isMelody) continue
    let midi = evento.midi
    let vueltas = 0
    while ((midi < minimo || midi > maximo) && vueltas < MAXIMO_AJUSTES_OCTAVA) {
      midi += midi < minimo ? SEMITONOS_POR_OCTAVA : -SEMITONOS_POR_OCTAVA
      vueltas += 1
    }
    if (midi !== evento.midi && midi >= minimo && midi <= maximo) {
      ajustarAltura(evento, midi, tonalidad)
      huboCambio = true
    }
  }
  return huboCambio
}

/**
 * Reduce la apertura de un grupo simultáneo acercando las notas interiores
 * al ancla (nota aguda en derecha, bajo en izquierda) por octavas.
 * @param grupo Notas simultáneas de una mano.
 * @param mano Mano a la que pertenece el grupo.
 * @param extensionMaxima Apertura máxima permitida en semitonos (`0` sin límite).
 * @param respetarMelodia Si debe ignorar las notas marcadas como melodía.
 * @param tonalidad Armadura para el nombre enarmónico.
 * @returns `true` si alguna nota cambió de altura.
 */
function limitarExtension(
  grupo: NoteEvent[],
  mano: Hand,
  extensionMaxima: number,
  respetarMelodia: boolean,
  tonalidad: string,
): boolean {
  if (extensionMaxima <= 0 || grupo.length < 2) return false
  const ordenados = [...grupo].sort((a, b) => a.midi - b.midi)
  const ancla = mano === 'right' ? ordenados[ordenados.length - 1] : ordenados[0]
  let huboCambio = false

  for (const evento of ordenados) {
    if (evento === ancla) continue
    if (respetarMelodia && evento.isMelody) continue
    let midi = evento.midi
    let vueltas = 0
    if (mano === 'right') {
      while (ancla.midi - midi > extensionMaxima && vueltas < MAXIMO_AJUSTES_OCTAVA) {
        midi += SEMITONOS_POR_OCTAVA
        vueltas += 1
      }
      if (midi > ancla.midi) continue
    } else {
      while (midi - ancla.midi > extensionMaxima && vueltas < MAXIMO_AJUSTES_OCTAVA) {
        midi -= SEMITONOS_POR_OCTAVA
        vueltas += 1
      }
      if (midi < ancla.midi) continue
    }
    if (midi !== evento.midi) {
      ajustarAltura(evento, midi, tonalidad)
      huboCambio = true
    }
  }
  return huboCambio
}

/**
 * Detecta notas duplicadas tras una transposición por octavas; conserva la melodía.
 * @param grupo Notas simultáneas de una mano.
 * @returns Identificadores de eventos que deben eliminarse.
 */
function idsDuplicados(grupo: NoteEvent[]): string[] {
  const porAltura = new Map<number, NoteEvent>()
  const eliminados: string[] = []
  for (const evento of grupo) {
    const existente = porAltura.get(evento.midi)
    if (!existente) {
      porAltura.set(evento.midi, evento)
      continue
    }
    if (!existente.isMelody && evento.isMelody) {
      eliminados.push(existente.id)
      porAltura.set(evento.midi, evento)
    } else {
      eliminados.push(evento.id)
    }
  }
  return eliminados
}

/**
 * Limita el salto entre el grupo actual y el anterior desplazando el grupo
 * completo por octavas cuando el resultado cabe en la tesitura.
 * @param grupo Grupo actual (se modifica in situ).
 * @param mano Mano del grupo.
 * @param saltoMaximo Distancia máxima permitida (`0` sin límite).
 * @param opciones Opciones completas de la regla.
 * @param estado Estado con el representante anterior de la mano.
 * @param tonalidad Armadura del compás.
 */
function limitarSalto(
  grupo: NoteEvent[],
  mano: Hand,
  saltoMaximo: number,
  opciones: OpcionesExtensionMano,
  estado: EstadoMano,
  tonalidad: string,
): void {
  const representante = elegirRepresentante(grupo, mano)
  const previo = estado.representantePrevio
  if (saltoMaximo > 0 && previo !== null) {
    const contieneMelodia = grupo.some((evento) => evento.isMelody)
    if (!(opciones.respetarMelodia && contieneMelodia)) {
      const ambito =
        mano === 'right' ? opciones.ambitoManoDerecha : opciones.ambitoManoIzquierda
      let vueltas = 0
      while (Math.abs(representante.midi - previo) > saltoMaximo && vueltas < MAXIMO_AJUSTES_OCTAVA) {
        const direccion = representante.midi > previo ? -1 : 1
        const desplazamiento = direccion * SEMITONOS_POR_OCTAVA
        const fueraDeAmbito =
          ambito !== undefined &&
          grupo.some(
            (evento) => evento.midi + desplazamiento < ambito[0] || evento.midi + desplazamiento > ambito[1],
          )
        if (fueraDeAmbito) break
        for (const evento of grupo) {
          ajustarAltura(evento, evento.midi + desplazamiento, tonalidad)
        }
        vueltas += 1
      }
    }
  }
  estado.representantePrevio = elegirRepresentante(grupo, mano).midi
}

/**
 * Regla pura de ergonomía (RF-04.4): transposición por octavas de notas
 * aisladas para reducir aperturas, saltos y ajustar la tesitura de cada mano.
 * No altera duraciones ni posiciones, por lo que mantiene la métrica intacta.
 * @param score Partitura original.
 * @param opciones Parciales que sobrescriben las opciones por defecto.
 * @returns Copia de la partitura con alturas ajustadas.
 */
export function constrainHandRange(
  score: ScoreModel,
  opciones: Partial<OpcionesExtensionMano> = {},
): ScoreModel {
  const opcionesCompletas: OpcionesExtensionMano = {
    ...OPCIONES_EXTENSION_MANO_DEFECTO,
    ...opciones,
  }
  const copia = clonarPartitura(score)
  const estados: Record<Hand, EstadoMano> = {
    right: { representantePrevio: null },
    left: { representantePrevio: null },
  }

  copia.measures = copia.measures.map((compas) => {
    const eliminados = new Set<string>()

    for (const mano of ['right', 'left'] as const) {
      const grupos = agruparGruposMano(compas, mano)
      const extensionMaxima =
        mano === 'right'
          ? opcionesCompletas.extensionMaximaManoDerechaSemitonos
          : opcionesCompletas.extensionMaximaManoIzquierdaSemitonos
      const saltoMaximo =
        mano === 'right'
          ? opcionesCompletas.saltoMaximoManoDerechaSemitonos
          : opcionesCompletas.saltoMaximoManoIzquierdaSemitonos
      const ambito =
        mano === 'right' ? opcionesCompletas.ambitoManoDerecha : opcionesCompletas.ambitoManoIzquierda

      for (const grupo of grupos) {
        const cambioExtensionInicial = limitarExtension(
          grupo.eventos,
          mano,
          extensionMaxima,
          opcionesCompletas.respetarMelodia,
          compas.keySignature,
        )
        const cambioAmbito = limitarAmbito(
          grupo.eventos,
          ambito,
          opcionesCompletas.respetarMelodia,
          compas.keySignature,
        )
        const cambioExtensionFinal = limitarExtension(
          grupo.eventos,
          mano,
          extensionMaxima,
          opcionesCompletas.respetarMelodia,
          compas.keySignature,
        )
        if (cambioExtensionInicial || cambioAmbito || cambioExtensionFinal) {
          for (const id of idsDuplicados(grupo.eventos)) eliminados.add(id)
        }
        limitarSalto(
          grupo.eventos,
          mano,
          saltoMaximo,
          opcionesCompletas,
          estados[mano],
          compas.keySignature,
        )
      }
    }

    if (eliminados.size === 0) return compas
    return {
      ...compas,
      events: compas.events.filter((evento) => !eliminados.has(evento.id)),
    }
  })

  return copia
}
