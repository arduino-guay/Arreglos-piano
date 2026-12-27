import { tagMelody } from '../analisis/tagMelody'
import type { Hand, NoteEvent, ScoreModel } from '../modelo/tipos'
import { collapseArpeggios, OPCIONES_COLAPSO_ARPEGIOS_DEFECTO, type OpcionesColapsoArpegios } from './collapseArpeggios'
import { constrainHandRange, type OpcionesExtensionMano } from './constrainHandRange'
import { estabilizarRitmo, type OpcionesEstabilizacionRitmica } from './estabilizarRitmo'
import { reduceChordDensity, type OpcionesDensidadAcordes } from './reduceChordDensity'
import { removeOrnaments } from './removeOrnaments'
import { clonarPartitura } from './utilidades'

const MAX_NOTAS_MANO_DERECHA_PRINCIPIANTE = 2
const MAX_NOTAS_MANO_IZQUIERDA_PRINCIPIANTE = 2
const MAX_NOTAS_MANO_DERECHA_INTERMEDIO = 3
const MAX_NOTAS_MANO_IZQUIERDA_INTERMEDIO = 3

const EXTENSION_MAXIMA_SEMITONOS = 12
const SALTO_MAXIMO_SEMITONOS = 12

/** Tesitura cómoda de la mano izquierda en los perfiles simplificados: Do2–Do4. */
const AMBITO_IZQUIERDO_SIMPLIFICADO: readonly [number, number] = [36, 60]

const DURACION_MAXIMA_ARPEGIO = 2
const DURACION_MAXIMA_SECUENCIA_ARPEGIO = 4
const MINIMO_NOTAS_ARPEGIO = 3
const CANTIDAD_NOTAS_ACORDE_PRINCIPIANTE = 2

const SUBDIVISION_PRINCIPIANTE = 0.5
const DURACION_MINIMA_PRINCIPIANTE = 0.5
const SUBDIVISION_INTERMEDIO = 0.25
const DURACION_MINIMA_INTERMEDIO = 0.25

const FIGURAS_PRINCIPIANTE: readonly number[] = [0.5, 1, 2, 4]

/** Identificador de los tres perfiles de dificultad de RF-03. */
export type IdPerfilDificultad = 'principiante' | 'intermedio_inicial' | 'original'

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
 * @returns Opciones de extensión y saltos.
 */
function opcionesExtension(): OpcionesExtensionMano {
  return {
    extensionMaximaManoDerechaSemitonos: EXTENSION_MAXIMA_SEMITONOS,
    extensionMaximaManoIzquierdaSemitonos: EXTENSION_MAXIMA_SEMITONOS,
    saltoMaximoManoDerechaSemitonos: SALTO_MAXIMO_SEMITONOS,
    saltoMaximoManoIzquierdaSemitonos: SALTO_MAXIMO_SEMITONOS,
    ambitoManoIzquierda: AMBITO_IZQUIERDO_SIMPLIFICADO,
    respetarMelodia: true,
  }
}

/**
 * Parámetros base de simplificación. Los usa el perfil «Principiante» y también
 * el perfil «Original» cuando se activan reglas manualmente, para que marcar las
 * cinco casillas reproduzca el resultado del perfil simplificado más suave.
 */
const OPCIONES_PRINCIPIANTE: PerfilDificultad['opciones'] = {
  colapsoArpegios: {
    modo: 'acorde',
    maxDuracionNotaBeats: DURACION_MAXIMA_ARPEGIO,
    minimoNotas: MINIMO_NOTAS_ARPEGIO,
    cantidadNotasAcorde: CANTIDAD_NOTAS_ACORDE_PRINCIPIANTE,
    duracionMaximaSecuenciaBeats: DURACION_MAXIMA_SECUENCIA_ARPEGIO,
    respetarMelodia: true,
  },
  densidad: {
    maxNotasManoDerecha: MAX_NOTAS_MANO_DERECHA_PRINCIPIANTE,
    maxNotasManoIzquierda: MAX_NOTAS_MANO_IZQUIERDA_PRINCIPIANTE,
  },
  extension: opcionesExtension(),
  ritmo: {
    subdivisionBeats: SUBDIVISION_PRINCIPIANTE,
    duracionMinimaBeats: DURACION_MINIMA_PRINCIPIANTE,
    duracionesPermitidas: FIGURAS_PRINCIPIANTE,
    absorberNotasBreves: true,
    respetarMelodia: true,
  },
}

/** Los tres perfiles preestablecidos de RF-03. */
export const PERFILES_DIFICULTAD: readonly PerfilDificultad[] = [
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
    opciones: OPCIONES_PRINCIPIANTE,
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
        cantidadNotasAcorde: CANTIDAD_NOTAS_ACORDE_PRINCIPIANTE,
        duracionMaximaSecuenciaBeats: DURACION_MAXIMA_SECUENCIA_ARPEGIO,
      },
      densidad: {
        maxNotasManoDerecha: MAX_NOTAS_MANO_DERECHA_INTERMEDIO,
        maxNotasManoIzquierda: MAX_NOTAS_MANO_IZQUIERDA_INTERMEDIO,
      },
      extension: opcionesExtension(),
      ritmo: {
        subdivisionBeats: SUBDIVISION_INTERMEDIO,
        duracionMinimaBeats: DURACION_MINIMA_INTERMEDIO,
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
    opciones: OPCIONES_PRINCIPIANTE,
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
