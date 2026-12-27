import { CursorType, GraphicalMeasure, OpenSheetMusicDisplay, PointF2D } from 'opensheetmusicdisplay'
import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react'
import { TAMANO_TEXTO_CIFRADO } from '../modelo/constantes'
import { OPCIONES_COLOREADO_NOTAS, OPCIONES_SIN_COLOREADO } from './coloreadoNotas'
import { buscarIndicePaso, calcularPasosDelCursor } from './sincronizacionCursor'

const COLOR_CURSOR = '#8E2F2B'
const ALFA_CURSOR = 0.24

interface PropsVisorPartitura {
  /** MusicXML que se desea renderizar con OSMD. */
  xml: string
  /** Identificador de carga del archivo; al cambiar se reinicia el desplazamiento al inicio. */
  versionPartitura: number
  /** Indica si la partitura se está reproduciendo para mostrar y mover el cursor. */
  reproduciendo: boolean
  /** Devuelve la posición actual de reproducción en negras. */
  obtenerPosicionBeats: () => number
  /** Colorea las cabezas de nota según su nombre (sin octava ni enarmonías). */
  colorearNotas: boolean
  /**
   * Compás marcado con el ratón para mostrar el cursor en él.
   * Se recibe un objeto nuevo en cada clic para que repetir el mismo compás también lo reubique.
   */
  compasMarcado: { readonly indice: number } | null
  /** Notifica el índice del compás pulsado en la partitura. */
  onSeleccionarCompas: (indiceCompas: number) => void
}

/**
 * Localiza el compás que contiene el punto pulsado por el ratón.
 * Se convierten las coordenadas de pantalla a unidades de OSMD para que funcione
 * con cualquier zoom o desplazamiento del visor.
 * @param osmd Instancia de OSMD con la partitura cargada.
 * @param evento Evento de clic sobre el visor.
 * @returns Índice del compás pulsado o `null` si el clic no cae sobre un compás.
 */
function obtenerCompasPulsado(
  osmd: OpenSheetMusicDisplay,
  evento: ReactMouseEvent<HTMLDivElement>,
): number | null {
  const hoja = osmd.GraphicSheet
  if (!hoja) return null
  const puntoSvg = hoja.domToSvg(new PointF2D(evento.clientX, evento.clientY))
  const medida = hoja.getClickedObjectOfType(hoja.svgToOsmd(puntoSvg), GraphicalMeasure)
  if (!medida) return null
  const indice = osmd.Sheet.SourceMeasures.indexOf(medida.parentSourceMeasure)
  return indice >= 0 ? indice : null
}

/**
 * Visor de partituras basado en OpenSheetMusicDisplay (SVG).
 * Crea una instancia nueva por cada MusicXML, la destruye al cambiar o desmontar
 * y sincroniza el cursor de OSMD con la posición de reproducción.
 * @param props `xml`, estado de reproducción y lector de posición en negras.
 * @returns Contenedor con la partitura renderizada o el error de carga.
 */
export function VisorPartitura({
  xml,
  versionPartitura,
  reproduciendo,
  obtenerPosicionBeats,
  colorearNotas,
  compasMarcado,
  onSeleccionarCompas,
}: PropsVisorPartitura) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null)
  const pasosCursorRef = useRef<number[]>([])
  const coloreadoAplicadoRef = useRef<boolean | null>(null)
  // XML que la instancia actual de OSMD ya tiene cargado; evita aplicar opciones antes de `load()`.
  const xmlCargadoRef = useRef<string | null>(null)
  const colorearNotasRef = useRef(colorearNotas)
  const desplazamientoRef = useRef(0)
  const versionAnteriorRef = useRef<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

  useEffect(() => {
    colorearNotasRef.current = colorearNotas
  }, [colorearNotas])

  useEffect(() => {
    const contenedor = contenedorRef.current
    if (!contenedor || !xml) return
    setError(null)
    setListo(false)

    // Si se regenera el XML de la misma partitura (por ejemplo al cambiar un acorde)
    // se conserva la posición de lectura; con un archivo nuevo se vuelve al inicio.
    const lienzo = contenedor.parentElement
    const mismaVersion = versionAnteriorRef.current === versionPartitura
    versionAnteriorRef.current = versionPartitura

    const osmd = new OpenSheetMusicDisplay(contenedor, {
      autoResize: true,
      backend: 'svg',
      drawTitle: false,
      drawComposer: false,
      drawLyricist: false,
      drawPartNames: false,
      drawingParameters: 'compact',
      disableCursor: false,
      followCursor: true,
      cursorsOptions: [
        { type: CursorType.Standard, color: COLOR_CURSOR, alpha: ALFA_CURSOR, follow: true },
      ],
    })
    osmdRef.current = osmd
    osmd.EngravingRules.ChordSymbolTextHeight = TAMANO_TEXTO_CIFRADO

    let activo = true
    osmd
      .load(xml)
      .then(() => {
        if (!activo) return
        // Se aplica aquí y no en un efecto: `setListo(false)`/`setListo(true)` pueden
        // agruparse en un mismo render y el efecto de coloreado no volvería a ejecutarse.
        osmd.setOptions(
          colorearNotasRef.current ? OPCIONES_COLOREADO_NOTAS : OPCIONES_SIN_COLOREADO,
        )
        osmd.render()
        if (lienzo) lienzo.scrollTop = mismaVersion ? desplazamientoRef.current : 0
        coloreadoAplicadoRef.current = colorearNotasRef.current
        // Precalcula los pulsos de cada paso con una copia del iterador para no mover el cursor visible.
        osmd.cursor.reset()
        pasosCursorRef.current = calcularPasosDelCursor(osmd.cursor.Iterator)
        osmd.cursor.hide()
        xmlCargadoRef.current = xml
        setListo(true)
      })
      .catch((fallo: unknown) => {
        if (!activo) return
        if (fallo instanceof Error && fallo.name === 'AbortError') return
        setError(fallo instanceof Error ? fallo.message : 'No se pudo renderizar la partitura.')
      })

    return () => {
      activo = false
      osmdRef.current = null
      pasosCursorRef.current = []
      coloreadoAplicadoRef.current = null
      xmlCargadoRef.current = null
      // Se anota antes de destruir OSMD porque vaciar el contenedor colapsa el scroll a cero.
      if (lienzo) desplazamientoRef.current = lienzo.scrollTop
      osmd.destroy()
    }
  }, [xml, versionPartitura])

  useEffect(() => {
    // `listo` puede seguir en true con el XML anterior en el primer render tras cambiarlo;
    // hasta que `load()` termine, no hay partitura que colorear.
    if (!listo || xmlCargadoRef.current !== xml) return
    const osmd = osmdRef.current
    if (!osmd) return
    if (coloreadoAplicadoRef.current === colorearNotas) return
    coloreadoAplicadoRef.current = colorearNotas

    osmd.setOptions(colorearNotas ? OPCIONES_COLOREADO_NOTAS : OPCIONES_SIN_COLOREADO)
    osmd.render()
  }, [listo, colorearNotas, xml])

  useEffect(() => {
    // Mientras el nuevo XML carga, `listo` puede seguir en true y `cursor` aún no existir.
    if (!listo || xmlCargadoRef.current !== xml) return
    const osmd = osmdRef.current
    if (!osmd?.cursor) return
    // Sin reproducción ni compás marcado no hay posición que señalar.
    if (!reproduciendo && !compasMarcado) {
      osmd.cursor.hide()
      return
    }

    const pasos = pasosCursorRef.current
    let indiceActual = 0
    let cuadro = 0
    let activo = true

    osmd.cursor.reset()
    osmd.cursor.show()

    /** Alinea el cursor de OSMD con el pulso actual de la reproducción o del compás marcado. */
    const sincronizar = (): void => {
      // Se vuelve a leer el cursor en cada cuadro: render() puede recrearlo al cambiar opciones.
      const cursor = osmd.cursor
      if (!activo || !cursor) return
      const objetivo = buscarIndicePaso(pasos, obtenerPosicionBeats())
      if (objetivo < indiceActual) {
        cursor.reset()
        indiceActual = 0
      }
      while (indiceActual < objetivo) {
        cursor.next()
        indiceActual += 1
      }
      if (reproduciendo) cuadro = window.requestAnimationFrame(sincronizar)
    }

    sincronizar()

    return () => {
      activo = false
      window.cancelAnimationFrame(cuadro)
      // El efecto de XML puede destruir OSMD antes de este cleanup, dejando `cursor` sin definir.
      osmd.cursor?.hide()
    }
  }, [listo, reproduciendo, obtenerPosicionBeats, xml, compasMarcado, colorearNotas])

  /**
   * Gestiona el clic sobre la partitura para marcar y mover el cursor al compás pulsado.
   * @param evento Evento de ratón sobre el visor.
   */
  const manejarClic = (evento: ReactMouseEvent<HTMLDivElement>): void => {
    const osmd = osmdRef.current
    if (!osmd || !listo || xmlCargadoRef.current !== xml) return
    const indice = obtenerCompasPulsado(osmd, evento)
    if (indice !== null) onSeleccionarCompas(indice)
  }

  return (
    <div className="partitura-lienzo">
      {error && (
        <p role="alert" className="visor-error">
          {error}
        </p>
      )}
      <div ref={contenedorRef} className="visor" onClick={manejarClic} />
    </div>
  )
}
