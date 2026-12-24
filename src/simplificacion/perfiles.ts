import { tagMelody } from '../analisis/tagMelody'
import type { Hand, NoteEvent, ScoreModel } from '../modelo/tipos'
import { collapseArpeggios, OPCIONES_COLAPSO_ARPEGIOS_DEFECTO, type OpcionesColapsoArpegios } from './collapseArpeggios'
import { constrainHandRange, type OpcionesExtensionMano } from './constrainHandRange'
import { estabilizarRitmo, type OpcionesEstabilizacionRitmica } from './estabilizarRitmo'
import { reduceChordDensity, type OpcionesDensidadAcordes } from './reduceChordDensity'
import { removeOrnaments } from './removeOrnaments'
import { clonarPartitura } from './utilidades'

const MAX_NOTAS_MANO_DERECHA_NIVEL_1 = 1
const MAX_NOTAS_MANO_IZQUIERDA_NIVEL_1 = 1
const MAX_NOTAS_MANO_DERECHA_NIVEL_2 = 2
const MAX_NOTAS_MANO_IZQUIERDA_NIVEL_2 = 2
const MAX_NOTAS_MANO_DERECHA_NIVEL_3 = 3
const MAX_NOTAS_MANO_IZQUIERDA_NIVEL_3 = 3

const EXTENSION_MAXIMA_NIVEL_1 = 12
const EXTENSION_MAXIMA_NIVEL_2 = 12
const EXTENSION_MAXIMA_NIVEL_3 = 12
const SALTO_MAXIMO_NIVEL_1 = 12
const SALTO_MAXIMO_NIVEL_2 = 12
const SALTO_MAXIMO_NIVEL_3 = 12

/** Tesitura cómoda de la mano izquierda en Nivel 1: Do2–Sol3. */
const AMBITO_IZQUIERDO_INICIAL: readonly [number, number] = [36, 55]
/** Tesitura de la mano izquierda en niveles 2 y 3: Do2–Do4. */
const AMBITO_IZQUIERDO_INTERMEDIO: readonly [number, number] = [36, 60]

const DURACION_MAXIMA_ARPEGIO = 2
const DURACION_MAXIMA_SECUENCIA_ARPEGIO = 4
const MINIMO_NOTAS_NIVEL_1 = 2
const MINIMO_NOTAS_ARPEGIO = 3
const CANTIDAD_NOTAS_ACORDE_NIVEL_1 = 1
const CANTIDAD_NOTAS_ACORDE_NIVEL_2 = 2

const SUBDIVISION_NIVEL_1 = 1
const DURACION_MINIMA_NIVEL_1 = 1
const SUBDIVISION_NIVEL_2 = 0.5
const DURACION_MINIMA_NIVEL_2 = 0.5
const SUBDIVISION_NIVEL_3 = 0.25
const DURACION_MINIMA_NIVEL_3 = 0.25

const FIGURAS_NIVEL_1: readonly number[] = [1, 2, 4]
const FIGURAS_NIVEL_2: readonly number[] = [0.5, 1, 2, 4]

/** Identificador de los cuatro perfiles de dificultad de RF-03. */
export type IdPerfilDificultad =
  | 'principiante_inicial'
  | 'principiante'
  | 'intermedio_inicial'
  | 'original'

/** Reglas activables individualmente sobre un perfil. */
export interface ReglasActivas {
  removeOrnaments: boolean
  collapseArpeggios: boolean
  reduceChordDensity: boolean
  constrainHandRange: boolean
  estabilizarRitmo: boolean
}

/** Identificador de una regla concreta. */
export type IdRegla = keyof ReglasActivas

/** Manos sobre las que actúan las reglas de simplificación. */
export type ManosActivas = Record<Hand, boolean>

/** Por defecto las reglas se aplican a ambas manos. */
export const MANOS_ACTIVAS_DEFECTO: ManosActivas = { right: true, left: true }

/** Configuración completa de un perfil de dificultad. */
export interface PerfilDificultad {
  id: IdPerfilDificultad
  nombre: string
  descripcion: string
  reglas: ReglasActivas
  opciones: {
    colapsoArpegios: OpcionesColapsoArpegios
    densidad: OpcionesDensidadAcordes
    extension: OpcionesExtensionMano
    ritmo: OpcionesEstabilizacionRitmica
  }
}

/**
 * Construye las opciones de ergonomía comunes a los perfiles simplificados.
 * @param ambitoIzquierdo Tesitura de la mano izquierda.
 * @returns Opciones de extensión y saltos.
 */
function opcionesExtension(
  ambitoIzquierdo: readonly [number, number],
): OpcionesExtensionMano {
  return {
    extensionMaximaManoDerechaSemitonos: EXTENSION_MAXIMA_NIVEL_2,
    extensionMaximaManoIzquierdaSemitonos: EXTENSION_MAXIMA_NIVEL_2,
    saltoMaximoManoDerechaSemitonos: SALTO_MAXIMO_NIVEL_2,
    saltoMaximoManoIzquierdaSemitonos: SALTO_MAXIMO_NIVEL_2,
    ambitoManoIzquierda: ambitoIzquierdo,
    respetarMelodia: true,
  }
}

/**
 * Parámetros base de simplificación. Los usa el perfil «Principiante Inicial»
 * y también el perfil «Original» cuando se activan reglas manualmente, para que
 * marcar las cinco casillas reproduzca exactamente el nivel inicial.
 */
const OPCIONES_PRINCIPIANTE_INICIAL: PerfilDificultad['opciones'] = {
  colapsoArpegios: {
    modo: 'fundamental',
    maxDuracionNotaBeats: DURACION_MAXIMA_ARPEGIO,
    minimoNotas: MINIMO_NOTAS_NIVEL_1,
    cantidadNotasAcorde: CANTIDAD_NOTAS_ACORDE_NIVEL_1,
    duracionMaximaSecuenciaBeats: DURACION_MAXIMA_SECUENCIA_ARPEGIO,
    respetarMelodia: true,
  },
  densidad: {
    maxNotasManoDerecha: MAX_NOTAS_MANO_DERECHA_NIVEL_1,
    maxNotasManoIzquierda: MAX_NOTAS_MANO_IZQUIERDA_NIVEL_1,
  },
  extension: {
    ...opcionesExtension(AMBITO_IZQUIERDO_INICIAL),
    extensionMaximaManoDerechaSemitonos: EXTENSION_MAXIMA_NIVEL_1,
    extensionMaximaManoIzquierdaSemitonos: EXTENSION_MAXIMA_NIVEL_1,
    saltoMaximoManoDerechaSemitonos: SALTO_MAXIMO_NIVEL_1,
    saltoMaximoManoIzquierdaSemitonos: SALTO_MAXIMO_NIVEL_1,
  },
  ritmo: {
    subdivisionBeats: SUBDIVISION_NIVEL_1,
    duracionMinimaBeats: DURACION_MINIMA_NIVEL_1,
    duracionesPermitidas: FIGURAS_NIVEL_1,
    absorberNotasBreves: true,
    respetarMelodia: true,
  },
}

/** Los cuatro perfiles preestablecidos de RF-03. */
export const PERFILES_DIFICULTAD: readonly PerfilDificultad[] = [
  {
    id: 'principiante_inicial',
    nombre: 'Principiante Inicial',
    descripcion: 'Melodía sola en la derecha y bajo reducido en la izquierda (Do2–Sol3).',
    reglas: {
      removeOrnaments: true,
      collapseArpeggios: true,
      reduceChordDensity: true,
      constrainHandRange: true,
      estabilizarRitmo: true,
    },
    opciones: OPCIONES_PRINCIPIANTE_INICIAL,
  },
  {
    id: 'principiante',
    nombre: 'Principiante',
    descripcion: 'Melodía con apoyos en tiempos fuertes y acordes en bloque sencillos.',
    reglas: {
      removeOrnaments: true,
      collapseArpeggios: true,
      reduceChordDensity: true,
      constrainHandRange: true,
      estabilizarRitmo: true,
    },
    opciones: {
      colapsoArpegios: {
        modo: 'acorde',
        maxDuracionNotaBeats: DURACION_MAXIMA_ARPEGIO,
        minimoNotas: MINIMO_NOTAS_ARPEGIO,
        cantidadNotasAcorde: CANTIDAD_NOTAS_ACORDE_NIVEL_2,
        duracionMaximaSecuenciaBeats: DURACION_MAXIMA_SECUENCIA_ARPEGIO,
        respetarMelodia: true,
      },
      densidad: {
        maxNotasManoDerecha: MAX_NOTAS_MANO_DERECHA_NIVEL_2,
        maxNotasManoIzquierda: MAX_NOTAS_MANO_IZQUIERDA_NIVEL_2,
      },
      extension: opcionesExtension(AMBITO_IZQUIERDO_INTERMEDIO),
      ritmo: {
        subdivisionBeats: SUBDIVISION_NIVEL_2,
        duracionMinimaBeats: DURACION_MINIMA_NIVEL_2,
        duracionesPermitidas: FIGURAS_NIVEL_2,
        absorberNotasBreves: true,
        respetarMelodia: true,
      },
    },
  },
  {
    id: 'intermedio_inicial',
    nombre: 'Intermedio Inicial',
    descripcion: 'Conserva patrones rítmicos y acordes de hasta tres notas por mano.',
    reglas: {
      removeOrnaments: true,
      collapseArpeggios: false,
      reduceChordDensity: true,
      constrainHandRange: true,
      estabilizarRitmo: true,
    },
    opciones: {
      colapsoArpegios: {
        ...OPCIONES_COLAPSO_ARPEGIOS_DEFECTO,
        modo: 'acorde',
        maxDuracionNotaBeats: DURACION_MAXIMA_ARPEGIO,
        minimoNotas: MINIMO_NOTAS_ARPEGIO,
        cantidadNotasAcorde: CANTIDAD_NOTAS_ACORDE_NIVEL_2,
        duracionMaximaSecuenciaBeats: DURACION_MAXIMA_SECUENCIA_ARPEGIO,
      },
      densidad: {
        maxNotasManoDerecha: MAX_NOTAS_MANO_DERECHA_NIVEL_3,
        maxNotasManoIzquierda: MAX_NOTAS_MANO_IZQUIERDA_NIVEL_3,
      },
      extension: {
        ...opcionesExtension(AMBITO_IZQUIERDO_INTERMEDIO),
        extensionMaximaManoDerechaSemitonos: EXTENSION_MAXIMA_NIVEL_3,
        extensionMaximaManoIzquierdaSemitonos: EXTENSION_MAXIMA_NIVEL_3,
        saltoMaximoManoDerechaSemitonos: SALTO_MAXIMO_NIVEL_3,
        saltoMaximoManoIzquierdaSemitonos: SALTO_MAXIMO_NIVEL_3,
      },
      ritmo: {
        subdivisionBeats: SUBDIVISION_NIVEL_3,
        duracionMinimaBeats: DURACION_MINIMA_NIVEL_3,
        absorberNotasBreves: false,
        respetarMelodia: true,
      },
    },
  },
  {
    id: 'original',
    nombre: 'Original',
    descripcion: 'Partitura sin modificaciones estructurales.',
    reglas: {
      removeOrnaments: false,
      collapseArpeggios: false,
      reduceChordDensity: false,
      constrainHandRange: false,
      estabilizarRitmo: false,
    },
    opciones: OPCIONES_PRINCIPIANTE_INICIAL,
  },
]

/**
 * Busca un perfil por su identificador.
 * @param id Identificador del perfil.
 * @returns Perfil encontrado.
 */
export function obtenerPerfilDificultad(id: IdPerfilDificultad): PerfilDificultad {
  const perfil = PERFILES_DIFICULTAD.find((candidato) => candidato.id === id)
  if (!perfil) throw new Error(`Perfil de dificultad desconocido: ${id}`)
  return perfil
}

/**
 * Devuelve una copia de las reglas por defecto de un perfil para editarlas en UI.
 * @param perfil Perfil de origen.
 * @returns Reglas activas editables.
 */
export function clonarReglasPerfil(perfil: PerfilDificultad): ReglasActivas {
  return { ...perfil.reglas }
}

/**
 * Ordena los eventos de un compás por inicio, adornos, mano, voz y altura.
 * @param a Primer evento.
 * @param b Segundo evento.
 * @returns Valor negativo si `a` va antes que `b`.
 */
function compararEventos(a: NoteEvent, b: NoteEvent): number {
  return (
    a.startBeat - b.startBeat ||
    Number(Boolean(b.isGraceNote)) - Number(Boolean(a.isGraceNote)) ||
    a.hand.localeCompare(b.hand) ||
    a.voice - b.voice ||
    a.midi - b.midi
  )
}

/**
 * Sustituye en la partida transformada las notas de las manos no seleccionadas
 * por las originales. Las reglas son independientes por mano, por lo que basta
 * con restaurar esas notas al final del pipeline.
 * @param original Partitura de entrada.
 * @param transformada Resultado del pipeline completo.
 * @param manosActivas Manos a las que se aplican las reglas.
 * @returns Partitura con las manos no seleccionadas intactas.
 */
function fusionarManos(
  original: ScoreModel,
  transformada: ScoreModel,
  manosActivas: ManosActivas,
): ScoreModel {
  if (manosActivas.right && manosActivas.left) return transformada
  return {
    ...transformada,
    measures: transformada.measures.map((compas, indice) => {
      const eventos = [
        ...compas.events.filter((evento) => manosActivas[evento.hand]),
        ...original.measures[indice].events.filter((evento) => !manosActivas[evento.hand]),
      ].sort(compararEventos)
      return { ...compas, events: eventos }
    }),
  }
}

/**
 * Aplica de forma pura el pipeline de simplificación de un perfil:
 * etiquetado de melodía y reglas activas en orden determinista.
 * @param score Partitura original (no se muta).
 * @param perfil Perfil de dificultad seleccionado.
 * @param reglasActivas Sobrescritura opcional de las reglas activas del perfil.
 * @param manosActivas Manos a las que se aplican las reglas; ambas por defecto.
 * @returns Nueva partitura simplificada.
 */
export function aplicarPerfil(
  score: ScoreModel,
  perfil: PerfilDificultad,
  reglasActivas: Partial<ReglasActivas> = {},
  manosActivas: ManosActivas = MANOS_ACTIVAS_DEFECTO,
): ScoreModel {
  const reglas: ReglasActivas = { ...perfil.reglas, ...reglasActivas }
  const algunaActiva = Object.values(reglas).some(Boolean)
  const algunaManoActiva = manosActivas.right || manosActivas.left
  if (!algunaActiva || !algunaManoActiva) return clonarPartitura(score)

  let resultado = tagMelody(score)
  if (reglas.removeOrnaments) resultado = removeOrnaments(resultado)
  if (reglas.collapseArpeggios) {
    resultado = collapseArpeggios(resultado, perfil.opciones.colapsoArpegios)
  }
  if (reglas.reduceChordDensity) {
    resultado = reduceChordDensity(resultado, perfil.opciones.densidad)
  }
  if (reglas.constrainHandRange) {
    resultado = constrainHandRange(resultado, perfil.opciones.extension)
  }
  if (reglas.estabilizarRitmo) {
    resultado = estabilizarRitmo(resultado, perfil.opciones.ritmo)
  }
  return fusionarManos(score, resultado, manosActivas)
}
