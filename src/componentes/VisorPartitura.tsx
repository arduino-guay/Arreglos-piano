import { CursorType, OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { useEffect, useRef, useState } from 'react'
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
}: PropsVisorPartitura) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const osmdRef = useRef<OpenSheetMusicDisplay | null>(null)
  const pasosCursorRef = useRef<number[]>([])
  const [error, setError] = useState<string | null>(null)
  const [listo, setListo] = useState(false)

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

    let activo = true
    osmd
      .load(xml)
      .then(() => {
        if (!activo) return
        osmd.render()
        // Precalcula los pulsos de cada paso con una copia del iterador para no mover el cursor visible.
        osmd.cursor.reset()
        pasosCursorRef.current = calcularPasosDelCursor(osmd.cursor.Iterator)
        osmd.cursor.hide()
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
      osmd.destroy()
    }
  }, [xml])

  useEffect(() => {
    if (!listo || !reproduciendo) return
    const osmd = osmdRef.current
    if (!osmd) return

    const cursor = osmd.cursor
    const pasos = pasosCursorRef.current
    let indiceActual = 0
    let cuadro = 0
    let activo = true

    cursor.reset()
    cursor.show()

    /** Alinea el cursor de OSMD con el pulso actual de la reproducción. */
    const sincronizar = (): void => {
      if (!activo) return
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
      cursor.hide()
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
