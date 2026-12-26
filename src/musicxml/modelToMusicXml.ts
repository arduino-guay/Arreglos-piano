import {
  BEATS_POR_REDONDA,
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
  TAMANO_FUENTE_SUBTITULO_MUSICXML,
  TAMANO_FUENTE_TITULO_MUSICXML,
  TIPO_ACORDE_DESCONOCIDO,
  TIPO_FIGURA_GRACIA,
  TOLERANCIA_METRICA_BEATS,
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

type ValorBeam = 'begin' | 'continue' | 'end' | 'forward hook' | 'backward hook'

interface EtiquetaBeam {
  numero: number
  valor: ValorBeam
}

interface ElementoBeam {
  evento: NoteEvent
  inicio: number
  duracion: number
  nivelBeam: number
}

/** Número de plicas unidas por cada tipo de figura (corchea = 1, semicorchea = 2...). */
const BEAMS_POR_TIPO_FIGURA: Record<string, number> = {
  eighth: 1,
  '16th': 2,
  '32nd': 3,
  '64th': 4,
}

const DENOMINADOR_COMPUESTO_BEAM = 8
const MULTIPLO_COMPUESTO_BEAM = 3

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
 * @param beams Etiquetas `<beam>` que agrupan la nota con figuras vecinas.
 * @returns XML de la nota.
 */
function escribirNota(
  evento: NoteEvent,
  voz: number,
  pentagrama: number,
  esAcorde: boolean,
  beams: readonly EtiquetaBeam[] = [],
): string {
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
  for (const beam of beams) {
    partes.push(`<beam number="${beam.numero}">${beam.valor}</beam>`)
  }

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
 * Calcula la duración de un grupo de plicas según la indicación de compás.
 * En compases simples agrupa por pulso; en compuestos (6/8, 9/8, 12/8, 3/8)
 * agrupa por pulso con puntillo para formar grupos de tres corcheas.
 * @param indicacionCompas [numerador, denominador] vigente.
 * @returns Duración del grupo en negras.
 */
function duracionGrupoBeam([numerador, denominador]: [number, number]): number {
  const pulso = BEATS_POR_REDONDA / denominador
  const esCompuesto =
    denominador === DENOMINADOR_COMPUESTO_BEAM &&
    numerador % MULTIPLO_COMPUESTO_BEAM === 0
  return esCompuesto ? pulso * MULTIPLO_COMPUESTO_BEAM : pulso
}

/**
 * Deduce la figura con la que se escribirá un evento del modelo.
 * @param evento Nota a analizar.
 * @returns Figura musical equivalente.
 */
function figuraDeEvento(evento: NoteEvent): FiguraMusical {
  if (evento.isGraceNote) {
    return { tipo: TIPO_FIGURA_GRACIA, puntillo: false, tresillo: false }
  }
  const duracion = Math.max(MINIMA_DURACION_DIVISIONES, beatsADivisiones(evento.durationBeats))
  return deducirFigura(duracion)
}

/**
 * Construye la secuencia de ataques de una voz tomando como representante de
 * cada acorde la nota base (la de mayor duración, que es la que recibe `<beam>`).
 * @param eventos Eventos de la voz.
 * @returns Ataques ordenados con su nivel de plica.
 */
function construirElementosBeam(eventos: NoteEvent[]): ElementoBeam[] {
  const normales = eventos
    .filter((evento) => !evento.isGraceNote)
    .sort(
      (a, b) =>
        a.startBeat - b.startBeat ||
        b.durationBeats - a.durationBeats ||
        a.midi - b.midi,
    )
  const elementos: ElementoBeam[] = []
  for (const evento of normales) {
    const ultimo = elementos[elementos.length - 1]
    if (ultimo && Math.abs(ultimo.inicio - evento.startBeat) <= TOLERANCIA_METRICA_BEATS) {
      continue
    }
    const figura = figuraDeEvento(evento)
    elementos.push({
      evento,
      inicio: evento.startBeat,
      duracion: evento.durationBeats,
      nivelBeam: BEAMS_POR_TIPO_FIGURA[figura.tipo] ?? 0,
    })
  }
  return elementos
}

/**
 * Añade una etiqueta `<beam>` a la lista de un evento.
 * @param mapa Etiquetas acumuladas por evento.
 * @param evento Evento al que pertenece la etiqueta.
 * @param numero Nivel de plica (1 = corchea, 2 = semicorchea...).
 * @param valor Estado de la plica en esa nota.
 */
function agregarBeam(
  mapa: Map<NoteEvent, EtiquetaBeam[]>,
  evento: NoteEvent,
  numero: number,
  valor: ValorBeam,
): void {
  const existentes = mapa.get(evento)
  if (existentes) existentes.push({ numero, valor })
  else mapa.set(evento, [{ numero, valor }])
}

/**
 * Asigna las etiquetas `begin`, `continue`, `end` o ganchos a un grupo de
 * ataques que se beaméa junto. Los niveles superiores al primero solo se
 * dibujan donde hay al menos dos figuras consecutivas que los necesiten;
 * una figura aislada recibe un gancho hacia delante o hacia atrás.
 * @param grupo Ataques del mismo grupo de plicas (al menos dos).
 * @param resultado Etiquetas acumuladas por evento.
 */
function asignarBeamsGrupo(
  grupo: ElementoBeam[],
  resultado: Map<NoteEvent, EtiquetaBeam[]>,
): void {
  const nivelMaximo = Math.max(...grupo.map((elemento) => elemento.nivelBeam))
  for (let nivel = 1; nivel <= nivelMaximo; nivel += 1) {
    let indice = 0
    while (indice < grupo.length) {
      if (grupo[indice].nivelBeam < nivel) {
        indice += 1
        continue
      }
      let fin = indice
      while (fin + 1 < grupo.length && grupo[fin + 1].nivelBeam >= nivel) {
        fin += 1
      }
      if (fin > indice) {
        for (let posicion = indice; posicion <= fin; posicion += 1) {
          const valor: ValorBeam =
            posicion === indice ? 'begin' : posicion === fin ? 'end' : 'continue'
          agregarBeam(resultado, grupo[posicion].evento, nivel, valor)
        }
      } else {
        const valor: ValorBeam = indice === grupo.length - 1 ? 'backward hook' : 'forward hook'
        agregarBeam(resultado, grupo[indice].evento, nivel, valor)
      }
      indice = fin + 1
    }
  }
}

/**
 * Calcula las agrupaciones de plicas de una voz completa. Los grupos nunca
 * cruzan un silencio ni el límite de pulso o pulso compuesto del compás.
 * @param eventos Eventos de la voz.
 * @param indicacionCompas Indicación de compás vigente.
 * @returns Etiquetas `<beam>` por evento (los eventos sin plica no aparecen).
 */
function calcularBeamsVoz(
  eventos: NoteEvent[],
  indicacionCompas: [number, number],
): Map<NoteEvent, EtiquetaBeam[]> {
  const duracionGrupo = duracionGrupoBeam(indicacionCompas)
  const elementos = construirElementosBeam(eventos)
  const resultado = new Map<NoteEvent, EtiquetaBeam[]>()
  let grupoActual: ElementoBeam[] = []
  const cerrarGrupo = (): void => {
    if (grupoActual.length >= 2) asignarBeamsGrupo(grupoActual, resultado)
    grupoActual = []
  }

  let finAnterior = -Infinity
  let indiceGrupoPulso = -1
  for (const elemento of elementos) {
    const inicio = elemento.inicio
    const fin = inicio + elemento.duracion
    if (elemento.nivelBeam === 0) {
      cerrarGrupo()
      finAnterior = fin
      continue
    }

    const grupoPulso = Math.floor((inicio + TOLERANCIA_METRICA_BEATS) / duracionGrupo)
    const contiguo =
      grupoActual.length > 0 &&
      Math.abs(inicio - finAnterior) <= TOLERANCIA_METRICA_BEATS &&
      grupoPulso === indiceGrupoPulso
    if (grupoActual.length > 0 && !contiguo) cerrarGrupo()
    if (grupoActual.length === 0) indiceGrupoPulso = grupoPulso
    grupoActual.push(elemento)
    finAnterior = fin
  }
  cerrarGrupo()
  return resultado
}

/**
 * Escribe una voz completa rellenando con silencios los huecos hasta la métrica del compás.
 * @param bloque Notas de una mano y voz.
 * @param totalDivisiones Duración total del compás en divisiones.
 * @param pentagrama Número de pentagrama.
 * @param indicacionCompas Indicación de compás para agrupar las plicas.
 * @returns XML concatenado de las notas y silencios de la voz.
 */
function escribirVoz(
  bloque: BloqueVoz,
  totalDivisiones: number,
  pentagrama: number,
  indicacionCompas: [number, number],
): string {
  const eventos = ordenarEventosVoz(bloque.eventos)
  const beams = calcularBeamsVoz(bloque.eventos, indicacionCompas)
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
      const beamsEvento = posicion > 0 ? [] : beams.get(evento) ?? []
      partes.push(escribirNota(evento, bloque.voz, pentagrama, posicion > 0, beamsEvento))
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
        ? escribirVoz(bloque, totalDivisiones, pentagrama, compas.timeSignature)
        : escribirCompasVacio(pentagrama, totalDivisiones),
    )
  })

  partes.push('</measure>')
  return partes.join('')
}

/**
 * Serializa los créditos de portada (título, subtítulo y compositor) para que
 * OSMD y otros editores de MusicXML los muestren al imprimir o abrir el archivo.
 * @param score Modelo interno con los metadatos.
 * @returns Elementos `<credit>` de la primera página.
 */
function escribirCreditosObra(score: ScoreModel): string[] {
  const creditos = [
    `<credit page="1"><credit-type>title</credit-type>` +
      `<credit-words justify="center" valign="top" font-size="${TAMANO_FUENTE_TITULO_MUSICXML}">` +
      `${escaparXml(score.title)}</credit-words></credit>`,
  ]
  const subtitulo = score.subtitle?.trim()
  if (subtitulo) {
    creditos.push(
      `<credit page="1"><credit-type>subtitle</credit-type>` +
        `<credit-words justify="center" valign="top" font-size="${TAMANO_FUENTE_SUBTITULO_MUSICXML}">` +
        `${escaparXml(subtitulo)}</credit-words></credit>`,
    )
  }
  const compositor = score.composer?.trim()
  if (compositor) {
    creditos.push(
      `<credit page="1"><credit-type>composer</credit-type>` +
        `<credit-words justify="right" valign="bottom">${escaparXml(compositor)}</credit-words></credit>`,
    )
  }
  return creditos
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
    ...escribirCreditosObra(score),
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
