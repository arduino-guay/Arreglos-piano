/**
 * Constantes musicales y de configuración compartidas por todo el Sprint 1.
 * Cualquier valor numérico con significado debe vivir aquí para evitar números mágicos.
 */

export const SEMITONOS_POR_OCTAVA = 12
export const DESPLAZAMIENTO_OCTAVA_MIDI = 1
export const MIDI_DO_CENTRAL = 60
export const SEMITONOS_TRANSPOSICION_MINIMOS = -6
export const SEMITONOS_TRANSPOSICION_MAXIMOS = 6
export const PASO_TRANSPOSICION_SEMITONOS = 1
export const TRANSPOSICION_DEFECTO_SEMITONOS = 0

export const COMPASES_POR_LINEA_IMPRESION_DEFECTO = 4
export const LINEAS_POR_PAGINA_IMPRESION_DEFECTO = 4
export const OPCIONES_COMPASES_POR_LINEA = [1, 2, 3, 4, 5, 6, 7, 8] as const
export const OPCIONES_LINEAS_POR_PAGINA = [1, 2, 3, 4, 5, 6, 7, 8] as const
/** Líneas por página que caben en A4 con zoom 1; por encima se reduce el zoom. */
export const LINEAS_BASE_ZOOM_IMPRESION = 4
export const ZOOM_IMPRESION_BASE = 1
export const ZOOM_IMPRESION_MINIMO = 0.5
export const PASO_REDUCCION_ZOOM_IMPRESION = 0.05
export const PAGINAS_MINIMAS_IMPRESION = 1
export const INTERVALO_NUMERACION_COMPASES_IMPRESION = 1
/**
 * Margen superior reservado en las páginas posteriores a la primera (en unidades OSMD;
 * 1 unidad = 10 px con zoom 1) para estampar el título corrido de la partitura.
 */
export const MARGEN_SUPERIOR_TITULO_IMPRESION = 9
/** Margen inferior reservado (mismas unidades) para estampar la numeración de página «x/n». */
export const MARGEN_INFERIOR_NUMERACION_IMPRESION = 8
/** Factor de espaciado horizontal de notas en impresión (1 = espaciado por defecto de OSMD). */
export const FACTOR_ESPACIADO_HORIZONTAL_IMPRESION = 0.45
/** Margen horizontal mínimo por compás en impresión, en unidades de pentagrama (1 unidad = 10 px con zoom 1). */
export const ADENDO_ESPACIADO_HORIZONTAL_IMPRESION = 0.8
export const PENTAGRAMA_MANO_DERECHA = 1
export const PENTAGRAMA_MANO_IZQUIERDA = 2
export const VOZ_DEFECTO = 1
export const DIVISIONES_POR_NEGRA_DEFECTO = 1
export const DIVISIONES_POR_NEGRA_SERIALIZACION = 48
export const MINIMA_DURACION_DIVISIONES = 1
export const TEMPO_DEFECTO_BPM = 120
export const DECIMALES_TEMPO = 2
export const TITULO_DEFECTO = 'Sin título'
export const ARMADURA_DEFECTO = 'C'
export const INDICACION_COMPAS_DEFECTO: [number, number] = [4, 4]
export const OCTAVA_DEFECTO_MUSICXML = 4
export const CINCOS_ARMADURA_DEFECTO = 0
export const BEATS_POR_REDONDA = 4
export const TOLERANCIA_METRICA_BEATS = 1e-6
export const MINIMO_NUMERADOR_COMPAS = 1
export const MINIMO_DENOMINADOR_COMPAS = 1

export const SEMITONOS_POR_PASO: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
}

/**
 * Índices de quintas de -7 a +7 desplazados por 7 para indexar el array.
 */
export const CINCOS_MINIMOS = -7
export const CINCOS_MAXIMOS = 7
export const DESPLAZAMIENTO_CINCOS = 7

export const TONALIDADES_MAYORES_POR_CINCOS: readonly string[] = [
  'Cb',
  'Gb',
  'Db',
  'Ab',
  'Eb',
  'Bb',
  'F',
  'C',
  'G',
  'D',
  'A',
  'E',
  'B',
  'F#',
  'C#',
]

export const TONALIDADES_MENORES_POR_CINCOS: readonly string[] = [
  'Abm',
  'Ebm',
  'Bbm',
  'Fm',
  'Cm',
  'Gm',
  'Dm',
  'Am',
  'Em',
  'Bm',
  'F#m',
  'C#m',
  'G#m',
  'D#m',
  'A#m',
]

/** Sufijo usado en cifrado americano para cada tipo de acorde MusicXML. */
export const TIPO_ACORDE_A_SUFIJO: Record<string, string> = {
  major: '',
  minor: 'm',
  augmented: 'aug',
  diminished: 'dim',
  dominant: '7',
  'major-seventh': 'maj7',
  'minor-seventh': 'm7',
  'diminished-seventh': 'dim7',
  'augmented-seventh': 'aug7',
  'half-diminished': 'm7b5',
  'major-minor': 'mMaj7',
  'major-sixth': '6',
  'minor-sixth': 'm6',
  'dominant-ninth': '9',
  'major-ninth': 'maj9',
  'minor-ninth': 'm9',
  'dominant-11th': '11',
  'major-11th': 'maj11',
  'minor-11th': 'm11',
  'dominant-13th': '13',
  'major-13th': 'maj13',
  'minor-13th': 'm13',
  'suspended-second': 'sus2',
  'suspended-fourth': 'sus4',
  power: '5',
}

export const SUFIJO_A_TIPO_ACORDE: Record<string, string> = Object.fromEntries(
  Object.entries(TIPO_ACORDE_A_SUFIJO).map(([tipo, sufijo]) => [sufijo, tipo]),
)

export const PORCENTAJE_COMPLETO = 100
export const DIGITOS_SEGUNDOS = 2
export const MAXIMO_INCIDENCIAS_MARGEN = 6
/** Decimales mostrados en la puntuación de cada candidato de cifrado. */
export const DECIMALES_PUNTUACION_CANDIDATO = 1
/** Máximo de cambios de cifrado que conserva el historial de deshacer. */
export const MAXIMO_PASOS_HISTORIAL_CIFRADO = 50
export const CANTIDAD_PENTAGRAMAS_PIANO = 2
export const LINEA_CLEF_SOL = 2
export const LINEA_CLEF_FA = 4
export const VERSION_MUSICXML = '3.1'
export const ID_PARTE_PIANO = 'P1'
export const NOMBRE_PARTE_PIANO = 'Piano'
export const TIPO_ACORDE_DESCONOCIDO = 'other'
export const TIPO_FIGURA_GRACIA = 'eighth'
/** Altura de los cifrados de acorde de OSMD en unidades de pentagrama (por defecto 2). */
export const TAMANO_TEXTO_CIFRADO = 2.4
/** Tamaño de fuente MusicXML de los créditos de título y subtítulo. */
export const TAMANO_FUENTE_TITULO_MUSICXML = 24
export const TAMANO_FUENTE_SUBTITULO_MUSICXML = 16

/** Nombres con sostenidos usados como respaldo al reconstruir una altura desde MIDI. */
export const NOMBRES_SOSTENIDOS_POR_SEMITONO: readonly string[] = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
]

/** Factor de velocidad neutro (tempo original de la partitura). */
export const VELOCIDAD_REPRODUCCION_DEFECTO = 1
/** Límites normales del metrónomo para el tempo de reproducción, en BPM. */
export const TEMPO_REPRODUCCION_MINIMO_BPM = 30
export const TEMPO_REPRODUCCION_MAXIMO_BPM = 240
export const PASO_TEMPO_REPRODUCCION_BPM = 1
export const SEGUNDOS_POR_MINUTO = 60
export const MILISEGUNDOS_POR_SEGUNDO = 1000
export const RETRASO_INICIO_REPRODUCCION_SEGUNDOS = 0.05
export const TOLERANCIA_TIEMPO_SEGUNDOS = 1e-6
export const VELOCIDAD_NOTA_MIDI = 90

/**
 * Balance de volumen entre manos en porcentaje: 0 equilibra ambas manos,
 * -100 (izquierda del deslizador) deja solo la mano izquierda y 100 solo la derecha.
 */
export const BALANCE_MANOS_MINIMO = -100
export const BALANCE_MANOS_MAXIMO = 100
export const BALANCE_MANOS_DEFECTO = 0
export const PASO_BALANCE_MANOS = 1
/** Constante de tiempo de la rampa de volumen al mover el balance, en segundos. */
export const CONSTANTE_TIEMPO_VOLUMEN_SEGUNDOS = 0.02

/** Figuras estándar expresadas en divisiones con 48 divisiones por negra. */
export const FIGURAS_MUSICALES: readonly { tipo: string; duracion: number; puntillo: boolean }[] = [
  { tipo: 'whole', duracion: 288, puntillo: true },
  { tipo: 'whole', duracion: 192, puntillo: false },
  { tipo: 'half', duracion: 144, puntillo: true },
  { tipo: 'half', duracion: 96, puntillo: false },
  { tipo: 'quarter', duracion: 72, puntillo: true },
  { tipo: 'quarter', duracion: 48, puntillo: false },
  { tipo: 'eighth', duracion: 36, puntillo: true },
  { tipo: 'eighth', duracion: 24, puntillo: false },
  { tipo: '16th', duracion: 18, puntillo: true },
  { tipo: '16th', duracion: 12, puntillo: false },
  { tipo: '32nd', duracion: 9, puntillo: true },
  { tipo: '32nd', duracion: 6, puntillo: false },
  { tipo: '64th', duracion: 3, puntillo: false },
]

/** Relación de tresillo (3 en el tiempo de 2) usada al deducir figuras. */
export const NUMERADOR_TRESILLO = 3
export const DENOMINADOR_TRESILLO = 2
