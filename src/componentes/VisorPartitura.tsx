import { CursorType, OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { useEffect, useRef, useState } from 'react'
import { TAMANO_TEXTO_CIFRADO } from '../modelo/constantes'
import { OPCIONES_COLOREADO_NOTAS, OPCIONES_SIN_COLOREADO } from './coloreadoNotas'
import { buscarIndicePaso, calcularPasosDelCursor } from './sincronizacionCursor'

const COLOR_CURSOR = '#8E2F2B'
const ALFA_CURSOR = 0.24

interface PropsVisorPartitura {
  /** MusicXML que se desea renderizar con OSMD. */
  xml: string
  /** Indica si la partitura se está reproduciendo para mostrar y mover el cursor. */
  reproduciendo: boolean
  /** Devuelve la posición actual de reproducción en negras. */
  obtenerPosicionBeats: () => number
  /** Colorea las cabezas de nota según su nombre (sin octava ni enarmonías). */
  colorearNotas: boolean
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
  reproduciendo,
  obtenerPosicionBeats,
  colorearNotas,
}: PropsVisorPartitura) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null)
  const pasosCursorRef = useRef<number[]>([])
  const coloreadoAplicadoRef = useRef<boolean | null>(null)
  // XML que la instancia actual de OSMD ya tiene cargado; evita aplicar opciones antes de `load()`.
  const xmlCargadoRef = useRef<string | null>(null)
  const colorearNotasRef = useRef(colorearNotas)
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
      osmd.destroy()
    }
  }, [xml])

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
    if (!listo || !reproduciendo || xmlCargadoRef.current !== xml) return
    const osmd = osmdRef.current
    if (!osmd?.cursor) return

    const pasos = pasosCursorRef.current
    let indiceActual = 0
    let cuadro = 0
    let activo = true

    osmd.cursor.reset()
    osmd.cursor.show()

    /** Alinea el cursor de OSMD con el pulso actual de la reproducción. */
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
      cuadro = window.requestAnimationFrame(sincronizar)
    }

    sincronizar()

    return () => {
      activo = false
      window.cancelAnimationFrame(cuadro)
      // El efecto de XML puede destruir OSMD antes de este cleanup, dejando `cursor` sin definir.
      osmd.cursor?.hide()
    }
  }, [listo, reproduciendo, obtenerPosicionBeats, xml])

  return (
    <div className="partitura-lienzo">
      {error && (
        <p role="alert" className="visor-error">
          {error}
        </p>
      )}
      <div ref={contenedorRef} className="visor" />
    </div>
  )
}
