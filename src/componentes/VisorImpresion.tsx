import { OpenSheetMusicDisplay } from 'opensheetmusicdisplay'
import { useEffect, useRef, useState } from 'react'
import {
  esDisposicionImpresionValida,
  estamparNumeracionYTituloPaginas,
  obtenerDisposicionImpresion,
  prepararXmlImpresion,
} from '../impresion/paginacionImpresion'
import {
  ADENDO_ESPACIADO_HORIZONTAL_IMPRESION,
  FACTOR_ESPACIADO_HORIZONTAL_IMPRESION,
  INTERVALO_NUMERACION_COMPASES_IMPRESION,
  LINEAS_BASE_ZOOM_IMPRESION,
  MARGEN_INFERIOR_NUMERACION_IMPRESION,
  MARGEN_SUPERIOR_TITULO_IMPRESION,
  PASO_REDUCCION_ZOOM_IMPRESION,
  TAMANO_TEXTO_CIFRADO,
  ZOOM_IMPRESION_BASE,
  ZOOM_IMPRESION_MINIMO,
} from '../modelo/constantes'
import { OPCIONES_COLOREADO_NOTAS, OPCIONES_SIN_COLOREADO } from './coloreadoNotas'

const COLOR_FONDO_PAGINA_IMPRESION = '#FFFFFF'

interface PropsVisorImpresion {
  /** MusicXML que se desea maquetar para impresión. */
  xml: string
  /** Título de la obra, estampado en las páginas posteriores a la primera. */
  titulo: string
  /** Compases forzados por línea. */
  compasesPorLinea: number
  /** Líneas forzadas por página. */
  lineasPorPagina: number
  /** Total de compases de la partitura, usado para validar la paginación. */
  totalCompases: number
  /** Colorea las cabezas de nota según su nombre, igual que en el editor. */
  colorearNotas: boolean
}

/**
 * Calcula el zoom de OSMD para que quepan las líneas pedidas en una página A4.
 * @param lineasPorPagina Líneas solicitadas por página.
 * @returns Zoom entre 0 y 1.
 */
function calcularZoomImpresion(lineasPorPagina: number): number {
  if (lineasPorPagina <= LINEAS_BASE_ZOOM_IMPRESION) return ZOOM_IMPRESION_BASE
  return LINEAS_BASE_ZOOM_IMPRESION / lineasPorPagina
}

/**
 * Renderiza la partitura en páginas A4 limpias con OSMD, respetando los
 * compases por línea y las líneas por página indicados. Reduce el zoom de
 * forma iterativa hasta que la maquetación cabe exactamente en la paginación.
 * @param props MusicXML y configuración de paginación.
 * @returns Contenedor con las páginas renderizadas o el error de carga.
 */
export function VisorImpresion({
  xml,
  titulo,
  compasesPorLinea,
  lineasPorPagina,
  totalCompases,
  colorearNotas,
}: PropsVisorImpresion) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const contenedor = contenedorRef.current
    if (!contenedor || !xml) return
    setError(null)

    const osmd = new OpenSheetMusicDisplay(contenedor, {
      autoResize: false,
      backend: 'svg',
      pageFormat: 'A4_P',
      pageBackgroundColor: COLOR_FONDO_PAGINA_IMPRESION,
      drawTitle: true,
      drawSubtitle: true,
      drawComposer: true,
      drawLyricist: false,
      drawPartNames: false,
      drawMeasureNumbers: true,
      drawMeasureNumbersOnlyAtSystemStart: false,
      measureNumberInterval: INTERVALO_NUMERACION_COMPASES_IMPRESION,
      useXMLMeasureNumbers: true,
      drawingParameters: 'compact',
      disableCursor: true,
      newPageFromXML: true,
    })
    // Regla no expuesta en IOSMDOptions: obliga a un salto de sistema cada N compases.
    osmd.EngravingRules.RenderXMeasuresPerLineAkaSystem = compasesPorLinea
    osmd.EngravingRules.ChordSymbolTextHeight = TAMANO_TEXTO_CIFRADO
    // El espaciado horizontal por defecto de OSMD es amplio: con 4 compases por sistema la
    // partitura solo cabe bajando el zoom a ~0.55. Reducir solo el espaciado horizontal permite
    // mantener 4 compases por línea con un tamaño de pentagrama legible.
    osmd.EngravingRules.VoiceSpacingMultiplierVexflow = FACTOR_ESPACIADO_HORIZONTAL_IMPRESION
    osmd.EngravingRules.VoiceSpacingAddendVexflow = ADENDO_ESPACIADO_HORIZONTAL_IMPRESION
    // En modo compacto OSMD pone a 0 el margen superior de las páginas 2+ y recorta octavas/ligaduras.
    // Se reserva margen arriba para el título corrido y abajo para la numeración de página.
    osmd.EngravingRules.PageTopMarginNarrow = MARGEN_SUPERIOR_TITULO_IMPRESION
    osmd.EngravingRules.PageBottomMargin = MARGEN_INFERIOR_NUMERACION_IMPRESION

    let activo = true
    const xmlPreparado = prepararXmlImpresion(xml, { compasesPorLinea, lineasPorPagina })
    osmd
      .load(xmlPreparado)
      .then(() => {
        if (!activo) return
        osmd.setOptions(colorearNotas ? OPCIONES_COLOREADO_NOTAS : OPCIONES_SIN_COLOREADO)

        const opciones = { compasesPorLinea, lineasPorPagina }
        let zoom = calcularZoomImpresion(lineasPorPagina)
        osmd.Zoom = zoom
        osmd.render()
        // OSMD rompe líneas/páginas por ancho o alto si no caben; se reduce el zoom
        // hasta que la disposición coincida con la configurada.
        // shortcut: por debajo de ZOOM_IMPRESION_MINIMO la notación deja de ser legible;
        // si ni así cabe, OSMD rompe líneas/páginas por su cuenta.
        while (
          zoom > ZOOM_IMPRESION_MINIMO &&
          !esDisposicionImpresionValida(
            obtenerDisposicionImpresion(osmd.GraphicSheet),
            opciones,
            totalCompases,
          )
        ) {
          zoom = Math.max(ZOOM_IMPRESION_MINIMO, zoom - PASO_REDUCCION_ZOOM_IMPRESION)
          osmd.Zoom = zoom
          osmd.render()
        }
        estamparNumeracionYTituloPaginas(contenedor, titulo)
      })
      .catch((fallo: unknown) => {
        if (!activo) return
        if (fallo instanceof Error && fallo.name === 'AbortError') return
        setError(fallo instanceof Error ? fallo.message : 'No se pudo preparar la impresión.')
      })

    return () => {
      activo = false
      osmd.destroy()
    }
  }, [xml, titulo, compasesPorLinea, lineasPorPagina, totalCompases, colorearNotas])

  return (
    <div className="partitura-lienzo-impresion">
      {error && (
        <p role="alert" className="visor-error">
          {error}
        </p>
      )}
      <div ref={contenedorRef} className="visor visor-impresion" />
    </div>
  )
}
