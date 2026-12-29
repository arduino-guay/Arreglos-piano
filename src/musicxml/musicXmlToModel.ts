import {
  ARMADURA_DEFECTO,
  CINCOS_ARMADURA_DEFECTO,
  DIVISIONES_POR_NEGRA_DEFECTO,
  INDICACION_COMPAS_DEFECTO,
  OCTAVA_DEFECTO_MUSICXML,
  PENTAGRAMA_MANO_DERECHA,
  PENTAGRAMA_MANO_IZQUIERDA,
  TEMPO_DEFECTO_BPM,
  TIPO_ACORDE_A_SUFIJO,
  TITULO_DEFECTO,
  VOZ_DEFECTO,
} from '../modelo/constantes'
import { formatearAltura, midiDesdeAltura, tonalidadDesdeCincos } from '../modelo/notas'
import type { ChordSymbol, Hand, Measure, ScoreModel } from '../modelo/tipos'

interface EstadoLectura {
  divisionesPorNegra: number
  indicacionCompas: [number, number]
  armadura: string
}

/** Devuelve el primer hijo directo con el nombre indicado. */
function hijoDirecto(elemento: Element, nombre: string): Element | undefined {
  return Array.from(elemento.children).find((hijo) => hijo.tagName === nombre)
}

/** Devuelve todos los hijos directos con el nombre indicado. */
function hijosDirectos(elemento: Element, nombre: string): Element[] {
  return Array.from(elemento.children).filter((hijo) => hijo.tagName === nombre)
}

/** Lee el texto de un hijo directo y lo convierte en entero. */
function leerEnteroHijo(elemento: Element, nombre: string, valorDefecto: number): number {
  const texto = hijoDirecto(elemento, nombre)?.textContent?.trim()
  if (!texto) return valorDefecto
  const valor = Number.parseInt(texto, 10)
  return Number.isFinite(valor) ? valor : valorDefecto
}

/** Convierte un número opcional de alteración MusicXML en entero. */
function leerAlteracion(elemento: Element | undefined): number {
  if (!elemento) return 0
  const texto = elemento.textContent?.trim()
  if (!texto) return 0
  const valor = Number.parseFloat(texto)
  return Number.isFinite(valor) ? Math.round(valor) : 0
}

/** Crédito de portada con tipo, texto y alineación centrada. */
interface CreditoObra {
  tipo?: string
  texto: string
  centrado: boolean
}

/** Lee los créditos de la primera página con su tipo MusicXML y su alineación. */
function leerCreditosObra(doc: Document): CreditoObra[] {
  return Array.from(doc.getElementsByTagName('credit'))
    .filter((credito) => (credito.getAttribute('page') ?? '1') === '1')
    .map((credito) => {
      const palabras = hijosDirectos(credito, 'credit-words')
      const texto = palabras
        .map((elemento) => elemento.textContent?.trim() ?? '')
        .filter(Boolean)
        .join(' ')
        .trim()
      const tipo = hijoDirecto(credito, 'credit-type')?.textContent?.trim().toLowerCase()
      const alineacion =
        palabras[0]?.getAttribute('justify') ?? palabras[0]?.getAttribute('halign')
      return { ...(tipo ? { tipo } : {}), texto, centrado: alineacion === 'center' }
    })
    .filter((credito) => credito.texto.length > 0)
}

/**
 * Extrae título, subtítulo y compositor de los campos estándar o, si faltan,
 * de los créditos de portada de MusicXML (también con `credit-type`).
 * @param doc Documento MusicXML ya parseado.
 * @returns Metadatos de la obra.
 */
function leerMetadatosObra(
  doc: Document,
): Pick<ScoreModel, 'title' | 'subtitle' | 'composer'> {
  const creditos = leerCreditosObra(doc)
  let titulo =
    doc.getElementsByTagName('work-title')[0]?.textContent?.trim() ??
    doc.getElementsByTagName('movement-title')[0]?.textContent?.trim() ??
    ''
  if (!titulo) titulo = creditos.find((credito) => credito.tipo === 'title')?.texto ?? ''
  if (!titulo) titulo = creditos.find((credito) => credito.centrado)?.texto ?? creditos[0]?.texto ?? ''
  if (!titulo) titulo = TITULO_DEFECTO

  const subtitulo =
    creditos.find((credito) => credito.tipo === 'subtitle')?.texto ??
    creditos.find(
      (credito) =>
        credito.centrado && credito.texto !== titulo && (!credito.tipo || credito.tipo === 'subtitle'),
    )?.texto
  const compositor =
    creditos.find((credito) => credito.tipo === 'composer')?.texto ??
    Array.from(doc.getElementsByTagName('creator'))
      .find((elemento) => (elemento.getAttribute('type') ?? '').toLowerCase() === 'composer')
      ?.textContent?.trim() ??
    creditos.find((credito) => !credito.centrado && !credito.tipo && credito.texto !== titulo)?.texto

  return {
    title: titulo,
    ...(subtitulo ? { subtitle: subtitulo } : {}),
    ...(compositor ? { composer: compositor } : {}),
  }
}

/** Obtiene el primer tempo explícito del documento o el valor por defecto. */
function leerTempo(doc: Document): number {
  const sonidos = Array.from(doc.getElementsByTagName('sound'))
  for (const sonido of sonidos) {
    const tempo = Number.parseFloat(sonido.getAttribute('tempo') ?? '')
    if (Number.isFinite(tempo) && tempo > 0) return tempo
  }
  const marcas = Array.from(doc.getElementsByTagName('per-minute'))
  for (const marca of marcas) {
    const tempo = Number.parseFloat(marca.textContent?.trim() ?? '')
    if (Number.isFinite(tempo) && tempo > 0) return tempo
  }
  return TEMPO_DEFECTO_BPM
}

/** Actualiza el estado de lectura con los elementos `<attributes>` de un compás. */
function leerAtributos(elemento: Element, estado: EstadoLectura): void {
  const divisiones = hijoDirecto(elemento, 'divisions')?.textContent?.trim()
  if (divisiones) {
    const valor = Number.parseInt(divisiones, 10)
    if (Number.isFinite(valor) && valor > 0) estado.divisionesPorNegra = valor
  }
  const clave = hijoDirecto(elemento, 'key')
  if (clave) {
    const cincos = leerEnteroHijo(clave, 'fifths', CINCOS_ARMADURA_DEFECTO)
    const modo = hijoDirecto(clave, 'mode')?.textContent?.trim().toLowerCase()
    estado.armadura = tonalidadDesdeCincos(cincos, modo)
  }
  const compas = hijoDirecto(elemento, 'time')
  if (compas) {
    const numerador = leerEnteroHijo(compas, 'beats', estado.indicacionCompas[0])
    const denominador = leerEnteroHijo(compas, 'beat-type', estado.indicacionCompas[1])
    if (numerador > 0 && denominador > 0) {
      estado.indicacionCompas = [numerador, denominador]
    }
  }
}

/** Construye un cifrado americano a partir de un elemento `<harmony>`. */
function leerSimboloAcorde(elemento: Element): string | null {
  const raiz = hijoDirecto(elemento, 'root')
  if (!raiz) return null
  const paso = hijoDirecto(raiz, 'root-step')?.textContent?.trim().toUpperCase()
  if (!paso) return null
  const alteracion = leerAlteracion(hijoDirecto(raiz, 'root-alter'))
  const simboloRaiz = `${paso}${alteracion > 0 ? '#'.repeat(alteracion) : 'b'.repeat(-alteracion)}`

  const tipo = hijoDirecto(elemento, 'kind')?.textContent?.trim().toLowerCase() ?? 'major'
  const sufijo = TIPO_ACORDE_A_SUFIJO[tipo] ?? ''

  let bajo = ''
  const elementoBajo = hijoDirecto(elemento, 'bass')
  if (elementoBajo) {
    const pasoBajo = hijoDirecto(elementoBajo, 'bass-step')?.textContent?.trim().toUpperCase()
    if (pasoBajo) {
      const alteracionBajo = leerAlteracion(hijoDirecto(elementoBajo, 'bass-alter'))
      const simboloBajo = `${pasoBajo}${alteracionBajo > 0 ? '#'.repeat(alteracionBajo) : 'b'.repeat(-alteracionBajo)}`
      bajo = `/${simboloBajo}`
    }
  }

  return `${simboloRaiz}${sufijo}${bajo}`
}

/** Extrae las marcas de ligadura (`start` / `stop`) de una nota MusicXML. */
function leerLigaduras(nota: Element): { tieStart: boolean; tieStop: boolean } {
  let tieStart = false
  let tieStop = false
  for (const ligadura of hijosDirectos(nota, 'tie')) {
    const tipo = ligadura.getAttribute('type')
    if (tipo === 'start') tieStart = true
    if (tipo === 'stop') tieStop = true
  }
  const notaciones = hijoDirecto(nota, 'notations')
  if (notaciones) {
    for (const ligadura of hijosDirectos(notaciones, 'tied')) {
      const tipo = ligadura.getAttribute('type')
      if (tipo === 'start') tieStart = true
      if (tipo === 'stop') tieStop = true
    }
  }
  return { tieStart, tieStop }
}

/** Determina la mano a partir del número de pentagrama MusicXML. */
function manoDesdePentagrama(pentagrama: number): Hand {
  return pentagrama === PENTAGRAMA_MANO_IZQUIERDA ? 'left' : 'right'
}

/**
 * Parsea un MusicXML `score-partwise` y lo convierte en el modelo interno.
 * Se procesan ambos pentagramas (`staff 1` / `staff 2`), voces, `<backup>`,
 * `<forward>`, ligaduras, notas de adorno, indicaciones de compás/armadura y
 * etiquetas `<harmony>`. Si el documento trae varias partes (habitual en
 * exportaciones con una parte por mano), sus compases se fusionan: la primera
 * parte alimenta el pentagrama de la mano derecha y la segunda el de la izquierda.
 * @param xml Contenido textual de un archivo MusicXML.
 * @returns Modelo interno listo para validar, serializar y reproducir.
 */
export function parsearMusicXml(xml: string): ScoreModel {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('El archivo no es un XML válido.')
  }

  const raiz = doc.documentElement
  if (!raiz || raiz.tagName !== 'score-partwise') {
    throw new Error('Solo se admite MusicXML con raíz <score-partwise>.')
  }

  const partes = Array.from(doc.getElementsByTagName('part'))
  if (partes.length === 0) {
    throw new Error('El MusicXML no contiene ninguna parte instrumental.')
  }

  const compases: Measure[] = []

  partes.forEach((parte, indiceParte) => {
    const esPartePrincipal = indiceParte === 0
    // Sin etiqueta `<staff>`, la primera parte es la mano derecha y las demás la izquierda.
    const pentagramaPorDefecto = esPartePrincipal
      ? PENTAGRAMA_MANO_DERECHA
      : PENTAGRAMA_MANO_IZQUIERDA
    // Las divisiones son locales a cada parte: no pueden compartirse al fusionarlas.
    const estado: EstadoLectura = {
      divisionesPorNegra: DIVISIONES_POR_NEGRA_DEFECTO,
      indicacionCompas: [...INDICACION_COMPAS_DEFECTO] as [number, number],
      armadura: ARMADURA_DEFECTO,
    }

    hijosDirectos(parte, 'measure').forEach((elementoCompas, indiceCompas) => {
      const numero = Number.parseInt(elementoCompas.getAttribute('number') ?? '', 10)
      const numeroCompas = Number.isFinite(numero) ? numero : indiceCompas + 1

      let compas = compases[indiceCompas]
      if (!compas) {
        compas = {
          number: numeroCompas,
          timeSignature: [...estado.indicacionCompas] as [number, number],
          keySignature: estado.armadura,
          events: [],
        }
        compases[indiceCompas] = compas
      }

      const eventos = compas.events
      const acordes: ChordSymbol[] = []
      let cursorDivisiones = 0
      let ultimoInicioDivisiones = 0
      let contadorNotas = eventos.length
      // Mayor posición alcanzada en el compás; mide su duración real (anacrusas incluidas).
      let maximoDivisiones = 0
      const anotarCursor = (divisiones: number): void => {
        if (divisiones > maximoDivisiones) maximoDivisiones = divisiones
      }

      for (const hijo of Array.from(elementoCompas.children)) {
        switch (hijo.tagName) {
          case 'attributes': {
            leerAtributos(hijo, estado)
            if (esPartePrincipal) {
              // La indicación vigente se refleja en este compás aunque aparezca en mitad de él.
              compas.timeSignature = [...estado.indicacionCompas] as [number, number]
              compas.keySignature = estado.armadura
            }
            break
          }
          case 'backup': {
            const duracion = leerEnteroHijo(hijo, 'duration', 0)
            cursorDivisiones = Math.max(0, cursorDivisiones - duracion)
            break
          }
          case 'forward': {
            const duracion = leerEnteroHijo(hijo, 'duration', 0)
            cursorDivisiones += duracion
            anotarCursor(cursorDivisiones)
            break
          }
          case 'harmony': {
            // Los cifrados se leen solo de la primera parte para no duplicar los repetidos.
            if (!esPartePrincipal) break
            const simbolo = leerSimboloAcorde(hijo)
            if (simbolo) {
              const desplazamiento = leerEnteroHijo(hijo, 'offset', 0)
              const inicio = Math.max(0, cursorDivisiones + desplazamiento)
              acordes.push({
                symbol: simbolo,
                startBeat: inicio / estado.divisionesPorNegra,
              })
            }
            break
          }
          case 'note': {
            const duracionTexto = hijoDirecto(hijo, 'duration')?.textContent?.trim()
            const duracionDivisiones = duracionTexto ? Number.parseInt(duracionTexto, 10) : 0
            const esGracia = Boolean(hijoDirecto(hijo, 'grace'))
            const esAcorde = Boolean(hijoDirecto(hijo, 'chord'))
            const esSilencio = Boolean(hijoDirecto(hijo, 'rest'))

            // Un silencio avanza el cursor sin generar evento, igual que una nota normal.
            if (esSilencio) {
              if (!esGracia && !esAcorde) {
                cursorDivisiones += duracionDivisiones
                anotarCursor(cursorDivisiones)
              }
              break
            }

            let inicioDivisiones: number
            if (esGracia) {
              inicioDivisiones = cursorDivisiones
            } else if (esAcorde) {
              // Las notas de acorde comparten el inicio de la nota anterior y no mueven el cursor.
              inicioDivisiones = ultimoInicioDivisiones
            } else {
              inicioDivisiones = cursorDivisiones
              ultimoInicioDivisiones = inicioDivisiones
              cursorDivisiones += duracionDivisiones
            }

            const altura = hijoDirecto(hijo, 'pitch')
            if (!altura) break
            if (!esGracia) anotarCursor(inicioDivisiones + duracionDivisiones)
            const paso = hijoDirecto(altura, 'step')?.textContent?.trim().toUpperCase()
            if (!paso) break
            const alteracion = leerAlteracion(hijoDirecto(altura, 'alter'))
            const octava = leerEnteroHijo(altura, 'octave', OCTAVA_DEFECTO_MUSICXML)
            const pentagrama = leerEnteroHijo(hijo, 'staff', pentagramaPorDefecto)
            const voz = leerEnteroHijo(hijo, 'voice', VOZ_DEFECTO)
            const ligaduras = leerLigaduras(hijo)

            eventos.push({
              id: `c${compas.number}-n${contadorNotas + 1}`,
              midi: midiDesdeAltura(paso, alteracion, octava),
              pitchName: formatearAltura(paso, alteracion, octava),
              startBeat: inicioDivisiones / estado.divisionesPorNegra,
              durationBeats: esGracia ? 0 : duracionDivisiones / estado.divisionesPorNegra,
              voice: voz,
              hand: manoDesdePentagrama(pentagrama),
              ...(esGracia ? { isGraceNote: true } : {}),
              ...(ligaduras.tieStart ? { tieStart: true } : {}),
              ...(ligaduras.tieStop ? { tieStop: true } : {}),
            })
            contadorNotas += 1
            break
          }
          default:
            break
        }
      }

      const duracionParte = maximoDivisiones / estado.divisionesPorNegra
      if (duracionParte > 0) {
        compas.durationBeats = Math.max(compas.durationBeats ?? 0, duracionParte)
      }
      if (acordes.length > 0) compas.chords = acordes
    })
  })

  return {
    ...leerMetadatosObra(doc),
    tempoBpm: leerTempo(doc),
    measures: compases,
  }
}
