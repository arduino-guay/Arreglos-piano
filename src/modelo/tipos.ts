/**
 * Mano que interpreta un evento dentro del pentagrama de piano.
 */
export type Hand = 'right' | 'left'

/**
 * Anotación de cifrado americano asociada a un compás.
 */
export interface ChordSymbol {
  /** Cifrado original, por ejemplo `C`, `Am7`, `G7` o `F/A`. */
  symbol: string
  /** Posición del acorde dentro del compás, medida en negras. */
  startBeat: number
  /** Indica que el acorde fue propuesto por el armonizador automático. */
  isSuggested?: boolean
}

/**
 * Nota individual de la partitura interna.
 */
export interface NoteEvent {
  /** Identificador estable dentro del modelo. */
  id: string
  /** Altura MIDI (60 equivale a Do central). */
  midi: number
  /** Nombre de altura con octava, por ejemplo `C4` o `F#4`. */
  pitchName: string
  /** Posición dentro del compás, medida en negras. */
  startBeat: number
  /** Duración en negras (1 = negra, 0.5 = corchea). */
  durationBeats: number
  /** Número de voz original del MusicXML. */
  voice: number
  /**
   * Mano asignada según el pentagrama (`staff 1` derecha, `staff 2` izquierda)
   * o, en partituras con una parte por mano, según el orden de la parte.
   */
  hand: Hand
  /** Marca notas de adorno o apoyaturas sin duración métrica. */
  isGraceNote?: boolean
  /** Inicio de ligadura de prolongación. */
  tieStart?: boolean
  /** Final de ligadura de prolongación. */
  tieStop?: boolean
  /** Etiquetado de la línea melódica principal (lo usa el análisis posterior). */
  isMelody?: boolean
}

/**
 * Compás de la partitura con su métrica, armadura, acordes y eventos.
 */
export interface Measure {
  /** Número de compás tal como aparece en el MusicXML. */
  number: number
  /** Indicación de compás: [numerador, denominador]. */
  timeSignature: [number, number]
  /**
   * Duración real del compás en negras según su contenido MusicXML.
   * En una anacrusa (o compás incompleto) es menor que la indicación de compás;
   * si no se informa, se asume la duración completa de la indicación.
   */
  durationBeats?: number
  /** Armadura en notación de tonalidad, por ejemplo `C`, `Bb` o `F#m`. */
  keySignature: string
  /** Acordes anotados o sugeridos alineados al inicio del compás. */
  chords?: ChordSymbol[]
  /** Notas del compás, ordenadas tal como llegan del origen. */
  events: NoteEvent[]
}

/**
 * Modelo interno unificado de partitura, independiente del formato de entrada.
 */
export interface ScoreModel {
  /** Título de la obra. */
  title: string
  /** Subtítulo opcional de la obra. */
  subtitle?: string
  /** Compositor o arreglista opcional de la obra. */
  composer?: string
  /** Tempo de referencia en pulsos por minuto. */
  tempoBpm: number
  /** Compases en orden de reproducción. */
  measures: Measure[]
}

/**
 * Factor de velocidad de reproducción derivado del tempo en BPM elegido (sin alterar la afinación).
 */
export type VelocidadReproduccion = number

/** Vista activa de la partitura en el área principal. */
export type VistaPartitura = 'original' | 'simplificada'
