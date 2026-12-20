import {
  CANTIDAD_PENTAGRAMAS_PIANO,
  DECIMALES_TEMPO,
  DIVISIONES_POR_NEGRA_SERIALIZACION,
  FIGURAS_MUSICALES,
  ID_PARTE_PIANO,
  LINEA_CLEF_FA,
  LINEA_CLEF_SOL,
  MINIMA_DURACION_DIVISIONES,
  NOMBRE_PARTE_PIANO,
  NUMERADOR_TRESILLO,
  DENOMINADOR_TRESILLO,
  PENTAGRAMA_MANO_DERECHA,
  PENTAGRAMA_MANO_IZQUIERDA,
  SUFIJO_A_TIPO_ACORDE,
  TIPO_ACORDE_DESCONOCIDO,
  TIPO_FIGURA_GRACIA,
  VERSION_MUSICXML,
  VOZ_DEFECTO,
} from '../modelo/constantes'
import {
  alturaDesdeMidi,
  beatsPorCompas,
  cincosDesdeTonalidad,
  parsearAltura,
} from '../modelo/notas'
import type { ChordSymbol, Hand, Measure, NoteEvent, ScoreModel } from '../modelo/tipos'

interface FiguraMusical {
  tipo: string
  puntillo: boolean
  tresillo: boolean
}

interface BloqueVoz {
  mano: Hand
  voz: number
  eventos: NoteEvent[]
}

interface AcordeDescompuesto {
  pasoRaiz: string
  alteracionRaiz: number
  sufijo: string
  pasoBajo?: string
  alteracionBajo?: number
}

/** Escapa caracteres reservados para insertarlos en texto XML. */
function escaparXml(texto: string): string {
  return texto
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

/** Escapa caracteres reservados para insertarlos en atributos XML. */
function escaparAtributo(texto: string): string {
  return escaparXml(texto).replaceAll('"', '&quot;')
}

/** Convierte pulsos de negra a divisiones enteras del serializador. */
function beatsADivisiones(beats: number): number {
  return Math.round(beats * DIVISIONES_POR_NEGRA_SERIALIZACION)
}

/** Comprueba si una duración coincide exactamente con una figura estándar o un tresillo. */
function esFiguraExacta(duracionDivisiones: number): boolean {
  if (FIGURAS_MUSICALES.some((figura) => figura.duracion === duracionDivisiones)) return true
  if ((duracionDivisiones * NUMERADOR_TRESILLO) % DENOMINADOR_TRESILLO !== 0) return false
  const base = (duracionDivisiones * NUMERADOR_TRESILLO) / DENOMINADOR_TRESILLO
  return FIGURAS_MUSICALES.some((figura) => figura.duracion === base)
}

/**
 * Deduce tipo, puntillo y tresillo de una duración expresada en divisiones.
 * @param duracionDivisiones Duración en divisiones (48 por negra).
 * @returns Figura lo más fiel posible a la duración indicada.
 */
function deducirFigura(duracionDivisiones: number): FiguraMusical {
  const exacta = FIGURAS_MUSICALES.find((figura) => figura.duracion === duracionDivisiones)
  if (exacta) return { tipo: exacta.tipo, puntillo: exacta.puntillo, tresillo: false }

  if ((duracionDivisiones * NUMERADOR_TRESILLO) % DENOMINADOR_TRESILLO === 0) {
    const base = (duracionDivisiones * NUMERADOR_TRESILLO) / DENOMINADOR_TRESILLO
    const figuraBase = FIGURAS_MUSICALES.find((figura) => figura.duracion === base)
    if (figuraBase) return { tipo: figuraBase.tipo, puntillo: figuraBase.puntillo, tresillo: true }
  }

  const masCercana = [...FIGURAS_MUSICALES].sort(
    (a, b) => Math.abs(a.duracion - duracionDivisiones) - Math.abs(b.duracion - duracionDivisiones),
  )[0]
  return { tipo: masCercana.tipo, puntillo: masCercana.puntillo, tresillo: false }
}

/** Serializa los elementos de figura (`type`, `dot`, `time-modification`). */
function escribirFigura(figura: FiguraMusical): string {
  const partes = [`<type>${figura.tipo}</type>`]
  if (figura.puntillo) partes.push('<dot/>')
  if (figura.tresillo) {
    partes.push(
      `<time-modification><actual-notes>${NUMERADOR_TRESILLO}</actual-notes>` +
        `<normal-notes>${DENOMINADOR_TRESILLO}</normal-notes></time-modification>`,
    )
  }
  return partes.join('')
}

/**
 * Serializa una nota del modelo como elemento `<note>`.
 * @param evento Evento a escribir.
 * @param voz Voz del bloque (coincide con `evento.voice`).
 * @param pentagrama Número de pentagrama MusicXML (1 derecha, 2 izquierda).
 * @param esAcorde Añade `<chord/>` para notas simultáneas del mismo inicio.
 * @returns XML de la nota.
 */
function escribirNota(evento: NoteEvent, voz: number, pentagrama: number, esAcorde: boolean): string {
  const partes: string[] = ['<note>']
  if (evento.isGraceNote) partes.push('<grace/>')
  if (esAcorde) partes.push('<chord/>')

  const altura = parsearAltura(evento.pitchName) ?? alturaDesdeMidi(evento.midi)
  const alteracion =
    altura.alteracion !== 0 ? `<alter>${altura.alteracion}</alter>` : ''
  partes.push(
    `<pitch><step>${altura.paso}</step>${alteracion}<octave>${altura.octava}</octave></pitch>`,
  )

  let figura: FiguraMusical
  if (evento.isGraceNote) {
    figura = { tipo: TIPO_FIGURA_GRACIA, puntillo: false, tresillo: false }
  } else {
    const duracion = Math.max(MINIMA_DURACION_DIVISIONES, beatsADivisiones(evento.durationBeats))
    partes.push(`<duration>${duracion}</duration>`)
    if (evento.tieStop) partes.push('<tie type="stop"/>')
    if (evento.tieStart) partes.push('<tie type="start"/>')
    figura = deducirFigura(duracion)
  }

  partes.push(`<voice>${voz}</voice>`)
  partes.push(escribirFigura(figura))
  partes.push(`<staff>${pentagrama}</staff>`)

  if (!evento.isGraceNote && (evento.tieStart || evento.tieStop)) {
    partes.push('<notations>')
    if (evento.tieStop) partes.push('<tied type="stop"/>')
    if (evento.tieStart) partes.push('<tied type="start"/>')
    partes.push('</notations>')
  }

  partes.push('</note>')
  return partes.join('')
}

/**
 * Serializa un silencio de duración arbitraria, dividiéndolo en figuras estándar.
 * @param duracionDivisiones Duración total del silencio.
 * @param voz Voz del bloque.
 * @param pentagrama Número de pentagrama.
 * @returns Lista de elementos `<note>` de silencio.
 */
function escribirSilencios(duracionDivisiones: number, voz: number, pentagrama: number): string[] {
  const silencios: string[] = []
  let restante = Math.round(duracionDivisiones)

  while (restante > 0) {
    let parte = restante
    if (!esFiguraExacta(restante)) {
      const figura = FIGURAS_MUSICALES.find((candidata) => candidata.duracion < restante)
      if (figura) parte = figura.duracion
    }
    const figura = deducirFigura(parte)
    silencios.push(
      `<note><rest/><duration>${parte}</duration><voice>${voz}</voice>` +
        `${escribirFigura(figura)}<staff>${pentagrama}</staff></note>`,
    )
    restante -= parte
  }

  return silencios
}

/** Serializa un compás completo de silencio para un pentagrama vacío. */
function escribirCompasVacio(pentagrama: number, duracionDivisiones: number): string {
  return (
    `<note><rest measure="yes"/><duration>${duracionDivisiones}</duration>` +
    `<voice>${VOZ_DEFECTO}</voice><type>whole</type><staff>${pentagrama}</staff></note>`
  )
}

/** Ordena las notas de una voz por inicio y coloca antes las notas de adorno. */
function ordenarEventosVoz(eventos: NoteEvent[]): NoteEvent[] {
  return [...eventos].sort(
    (a, b) =>
      a.startBeat - b.startBeat ||
      Number(Boolean(b.isGraceNote)) - Number(Boolean(a.isGraceNote)) ||
      a.midi - b.midi,
  )
}

/**
 * Escribe una voz completa rellenando con silencios los huecos hasta la métrica del compás.
 * @param bloque Notas de una mano y voz.
 * @param totalDivisiones Duración total del compás en divisiones.
 * @param pentagrama Número de pentagrama.
 * @returns XML concatenado de las notas y silencios de la voz.
 */
function escribirVoz(bloque: BloqueVoz, totalDivisiones: number, pentagrama: number): string {
  const eventos = ordenarEventosVoz(bloque.eventos)
  const partes: string[] = []
  let cursor = 0
  let indice = 0

  while (indice < eventos.length) {
    const inicioBeat = eventos[indice].startBeat
    const grupo: NoteEvent[] = []
    while (indice < eventos.length && eventos[indice].startBeat === inicioBeat) {
      grupo.push(eventos[indice])
      indice += 1
    }

    // Si el modelo llegase con un solapamiento, se desplaza al cursor para no generar XML inválido.
    const inicioDivisiones = Math.max(cursor, Math.min(totalDivisiones, beatsADivisiones(inicioBeat)))
    if (inicioDivisiones > cursor) {
      partes.push(...escribirSilencios(inicioDivisiones - cursor, bloque.voz, pentagrama))
      cursor = inicioDivisiones
    }

    const gracias = grupo.filter((evento) => evento.isGraceNote)
    const normales = grupo
      .filter((evento) => !evento.isGraceNote)
      .sort((a, b) => b.durationBeats - a.durationBeats)

    for (const gracia of gracias) {
      partes.push(escribirNota(gracia, bloque.voz, pentagrama, false))
    }

    let duracionMaxima = 0
    normales.forEach((evento, posicion) => {
      const duracion = Math.max(MINIMA_DURACION_DIVISIONES, beatsADivisiones(evento.durationBeats))
      duracionMaxima = Math.max(duracionMaxima, duracion)
      partes.push(escribirNota(evento, bloque.voz, pentagrama, posicion > 0))
    })

    cursor += duracionMaxima
  }

  if (cursor < totalDivisiones) {
    partes.push(...escribirSilencios(totalDivisiones - cursor, bloque.voz, pentagrama))
  }

  return partes.join('')
}

/** Agrupa los eventos del compás por mano y voz, con la mano derecha primero. */
function agruparBloquesVoz(eventos: NoteEvent[]): BloqueVoz[] {
  const mapa = new Map<string, BloqueVoz>()
  for (const evento of eventos) {
    const clave = `${evento.hand}:${evento.voice}`
    const existente = mapa.get(clave)
    if (existente) existente.eventos.push(evento)
    else mapa.set(clave, { mano: evento.hand, voz: evento.voice, eventos: [evento] })
  }
  return Array.from(mapa.values()).sort((a, b) => {
    if (a.mano !== b.mano) return a.mano === 'right' ? -1 : 1
    return a.voz - b.voz
  })
}

/** Escribe el bloque `<attributes>` inicial con división, armadura, compás, pentagramas y claves. */
function escribirAtributosIniciales(compas: Measure): string {
  const cincos = cincosDesdeTonalidad(compas.keySignature)
  const modo = compas.keySignature.endsWith('m') ? 'minor' : 'major'
  const [numerador, denominador] = compas.timeSignature
  return (
    `<attributes><divisions>${DIVISIONES_POR_NEGRA_SERIALIZACION}</divisions>` +
    `<key><fifths>${cincos}</fifths><mode>${modo}</mode></key>` +
    `<time><beats>${numerador}</beats><beat-type>${denominador}</beat-type></time>` +
    `<staves>${CANTIDAD_PENTAGRAMAS_PIANO}</staves>` +
    `<clef number="${PENTAGRAMA_MANO_DERECHA}"><sign>G</sign><line>${LINEA_CLEF_SOL}</line></clef>` +
    `<clef number="${PENTAGRAMA_MANO_IZQUIERDA}"><sign>F</sign><line>${LINEA_CLEF_FA}</line></clef>` +
    '</attributes>'
  )
}

/** Escribe un bloque `<attributes>` únicamente con los cambios de armadura y/o compás. */
function escribirAtributosCambio(
  compas: Measure,
  cambiaTonalidad: boolean,
  cambiaCompas: boolean,
): string {
  const partes = ['<attributes>']
  if (cambiaTonalidad) {
    const cincos = cincosDesdeTonalidad(compas.keySignature)
    const modo = compas.keySignature.endsWith('m') ? 'minor' : 'major'
    partes.push(`<key><fifths>${cincos}</fifths><mode>${modo}</mode></key>`)
  }
  if (cambiaCompas) {
    const [numerador, denominador] = compas.timeSignature
    partes.push(`<time><beats>${numerador}</beats><beat-type>${denominador}</beat-type></time>`)
  }
  partes.push('</attributes>')
  return partes.join('')
}

/** Escribe la indicación de tempo inicial como metrónomo y `<sound tempo>`. */
function escribirDireccionTempo(tempoBpm: number): string {
  const tempo = Number.isInteger(tempoBpm) ? String(tempoBpm) : tempoBpm.toFixed(DECIMALES_TEMPO)
  return (
    '<direction placement="above"><direction-type><metronome><beat-unit>quarter</beat-unit>' +
    `<per-minute>${tempo}</per-minute></metronome></direction-type><sound tempo="${tempo}"/></direction>`
  )
}

/** Descompone un nombre de nota con alteración y texto restante. */
function leerRaizNota(texto: string): { paso: string; alteracion: number; resto: string } | null {
  const coincidencia = /^([A-G])(#{1,2}|b{1,2})?(.*)$/.exec(texto)
  if (!coincidencia) return null
  const alteracionTexto = coincidencia[2] ?? ''
  const alteracion = alteracionTexto.length
    ? (alteracionTexto[0] === '#' ? 1 : -1) * alteracionTexto.length
    : 0
  return { paso: coincidencia[1], alteracion, resto: coincidencia[3] ?? '' }
}

/** Descompone un cifrado americano en raíz, sufijo y bajo opcional. */
function descomponerAcorde(simbolo: string): AcordeDescompuesto | null {
  const indiceBarra = simbolo.indexOf('/')
  const principal = indiceBarra >= 0 ? simbolo.slice(0, indiceBarra) : simbolo
  const textoBajo = indiceBarra >= 0 ? simbolo.slice(indiceBarra + 1) : ''
  const raiz = leerRaizNota(principal.trim())
  if (!raiz) return null
  const bajo = textoBajo ? leerRaizNota(textoBajo.trim()) : null
  return {
    pasoRaiz: raiz.paso,
    alteracionRaiz: raiz.alteracion,
    sufijo: raiz.resto.trim(),
    ...(bajo ? { pasoBajo: bajo.paso, alteracionBajo: bajo.alteracion } : {}),
  }
}

/**
 * Serializa un `ChordSymbol` como elemento `<harmony>` con `<offset>` si no empieza en el pulso 1.
 * @param acorde Acorde a serializar.
 * @returns XML del acorde o `null` si el símbolo no es interpretable.
 */
function escribirAcorde(acorde: ChordSymbol): string | null {
  const partesAcorde = descomponerAcorde(acorde.symbol)
  if (!partesAcorde) return null

  const tipo = SUFIJO_A_TIPO_ACORDE[partesAcorde.sufijo] ?? TIPO_ACORDE_DESCONOCIDO
  const alteracionRaiz =
    partesAcorde.alteracionRaiz !== 0
      ? `<root-alter>${partesAcorde.alteracionRaiz}</root-alter>`
      : ''

  const partes = [
    `<harmony><root><root-step>${partesAcorde.pasoRaiz}</root-step>${alteracionRaiz}</root>`,
    `<kind text="${escaparAtributo(acorde.symbol)}">${tipo}</kind>`,
  ]

  if (partesAcorde.pasoBajo) {
    const alteracionBajo =
      partesAcorde.alteracionBajo && partesAcorde.alteracionBajo !== 0
        ? `<bass-alter>${partesAcorde.alteracionBajo}</bass-alter>`
        : ''
    partes.push(
      `<bass><bass-step>${partesAcorde.pasoBajo}</bass-step>${alteracionBajo}</bass>`,
    )
  }

  const desplazamiento = beatsADivisiones(acorde.startBeat)
  if (desplazamiento > 0) partes.push(`<offset>${desplazamiento}</offset>`)
  partes.push('</harmony>')
  return partes.join('')
}

/**
 * Serializa un compás con sus atributos, acordes, voces de ambas manos y silencios de relleno.
 * @param compas Compás a serializar.
 * @param indice Índice del compás dentro de la partitura.
 * @param anterior Compás previo para detectar cambios de armadura y compás.
 * @param tempoBpm Tempo para la indicación inicial.
 * @returns XML del elemento `<measure>`.
 */
function escribirCompas(
  compas: Measure,
  indice: number,
  anterior: Measure | undefined,
  tempoBpm: number,
): string {
  const totalBeats = beatsPorCompas(compas.timeSignature)
  const totalDivisiones = Math.max(
    MINIMA_DURACION_DIVISIONES,
    Math.round(totalBeats * DIVISIONES_POR_NEGRA_SERIALIZACION),
  )
  const partes: string[] = [`<measure number="${escaparAtributo(String(compas.number))}">`]

  const esPrimero = indice === 0
  const cambiaTonalidad = !anterior || anterior.keySignature !== compas.keySignature
  const cambiaCompas =
    !anterior ||
    anterior.timeSignature[0] !== compas.timeSignature[0] ||
    anterior.timeSignature[1] !== compas.timeSignature[1]

  if (esPrimero) {
    partes.push(escribirAtributosIniciales(compas))
    partes.push(escribirDireccionTempo(tempoBpm))
  } else if (cambiaTonalidad || cambiaCompas) {
    partes.push(escribirAtributosCambio(compas, cambiaTonalidad, cambiaCompas))
  }

  for (const acorde of compas.chords ?? []) {
    const xmlAcorde = escribirAcorde(acorde)
    if (xmlAcorde) partes.push(xmlAcorde)
  }

  const bloques = agruparBloquesVoz(compas.events)
  const bloquesDerecha = bloques.filter((bloque) => bloque.mano === 'right')
  const bloquesIzquierda = bloques.filter((bloque) => bloque.mano === 'left')

  const secuencia: { pentagrama: number; bloque: BloqueVoz | null }[] = [
    ...(bloquesDerecha.length > 0
      ? bloquesDerecha.map((bloque) => ({ pentagrama: PENTAGRAMA_MANO_DERECHA, bloque }))
      : [{ pentagrama: PENTAGRAMA_MANO_DERECHA, bloque: null }]),
    ...(bloquesIzquierda.length > 0
      ? bloquesIzquierda.map((bloque) => ({ pentagrama: PENTAGRAMA_MANO_IZQUIERDA, bloque }))
      : [{ pentagrama: PENTAGRAMA_MANO_IZQUIERDA, bloque: null }]),
  ]

  secuencia.forEach(({ pentagrama, bloque }, posicion) => {
    // Cada bloque rellena hasta el final del compás; el backup devuelve el cursor al inicio.
    if (posicion > 0) partes.push(`<backup><duration>${totalDivisiones}</duration></backup>`)
    partes.push(
      bloque
        ? escribirVoz(bloque, totalDivisiones, pentagrama)
        : escribirCompasVacio(pentagrama, totalDivisiones),
    )
  })

  partes.push('</measure>')
  return partes.join('')
}

/**
 * Serializa el modelo interno a un MusicXML `score-partwise` válido.
 * Conserva compases, voces, armaduras, indicaciones de compás, acordes, ligaduras
 * y notas de adorno, rellenando con silencios los huecos necesarios.
 * @param score Modelo interno a exportar.
 * @returns Cadena XML completa con declaración.
 */
export function serializarMusicXml(score: ScoreModel): string {
  const lineas: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<score-partwise version="${VERSION_MUSICXML}">`,
    `<work><work-title>${escaparXml(score.title)}</work-title></work>`,
    '<part-list>',
    `<score-part id="${ID_PARTE_PIANO}"><part-name>${escaparXml(NOMBRE_PARTE_PIANO)}</part-name></score-part>`,
    '</part-list>',
    `<part id="${ID_PARTE_PIANO}">`,
  ]

  score.measures.forEach((compas, indice) => {
    lineas.push(escribirCompas(compas, indice, score.measures[indice - 1], score.tempoBpm))
  })

  lineas.push('</part>', '</score-partwise>')
  return lineas.join('\n')
}
