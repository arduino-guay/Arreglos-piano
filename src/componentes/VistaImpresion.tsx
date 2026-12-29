import { useState } from 'react'
import {
  COMPASES_POR_LINEA_IMPRESION_DEFECTO,
  LINEAS_POR_PAGINA_IMPRESION_DEFECTO,
  OPCIONES_COMPASES_POR_LINEA,
  OPCIONES_LINEAS_POR_PAGINA,
  PAGINAS_MINIMAS_IMPRESION,
} from '../modelo/constantes'
import { VisorImpresion } from './VisorImpresion'

interface PropsVistaImpresion {
  /** MusicXML de la vista activa. */
  xml: string
  /** Título mostrado en la barra de impresión. */
  titulo: string
  /** Nombre del archivo cargado. */
  nombreArchivo: string
  /** Total de compases para calcular el número de páginas. */
  totalCompases: number
  /** Indica si las notas deben imprimirse coloreadas por nombre. */
  colorearNotas: boolean
  /** Vuelve al editor. */
  onVolver: () => void
}

/**
 * Vista de impresión limpia: barra de configuración en pantalla y páginas A4
 * listas para imprimir o guardar como PDF con la impresión nativa del navegador.
 * @param props MusicXML, metadatos y callback para volver al editor.
 * @returns Interfaz de previsualización e impresión.
 */
export function VistaImpresion({
  xml,
  titulo,
  nombreArchivo,
  totalCompases,
  colorearNotas,
  onVolver,
}: PropsVistaImpresion) {
  const [compasesPorLinea, setCompasesPorLinea] = useState(COMPASES_POR_LINEA_IMPRESION_DEFECTO)
  const [lineasPorPagina, setLineasPorPagina] = useState(LINEAS_POR_PAGINA_IMPRESION_DEFECTO)
  const compasesPorPagina = compasesPorLinea * lineasPorPagina
  const totalPaginas = Math.max(
    PAGINAS_MINIMAS_IMPRESION,
    Math.ceil(totalCompases / compasesPorPagina),
  )

  return (
    <div className="vista-impresion">
      <header className="barra-impresion">
        <div className="identidad-impresion">
          <strong>Vista de impresión</strong>
          <span>
            {titulo} · {nombreArchivo}
          </span>
        </div>

        <label className="campo-impresion">
          <span>Compases por línea</span>
          <select
            className="selector-patron"
            value={compasesPorLinea}
            onChange={(evento) => setCompasesPorLinea(Number(evento.currentTarget.value))}
          >
            {OPCIONES_COMPASES_POR_LINEA.map((cantidad) => (
              <option key={cantidad} value={cantidad}>
                {cantidad}
              </option>
            ))}
          </select>
        </label>

        <label className="campo-impresion">
          <span>Líneas por página</span>
          <select
            className="selector-patron"
            value={lineasPorPagina}
            onChange={(evento) => setLineasPorPagina(Number(evento.currentTarget.value))}
          >
            {OPCIONES_LINEAS_POR_PAGINA.map((cantidad) => (
              <option key={cantidad} value={cantidad}>
                {cantidad}
              </option>
            ))}
          </select>
        </label>

        <span className="resumen-impresion">
          {totalPaginas} {totalPaginas === 1 ? 'página' : 'páginas'}
        </span>

        <div className="acciones-impresion">
          <button type="button" className="boton" onClick={onVolver}>
            Volver
          </button>
          <button type="button" className="boton primario" onClick={() => window.print()}>
            Imprimir / Guardar PDF
          </button>
        </div>
      </header>

      <main className="previsualizacion-impresion">
        <VisorImpresion
          xml={xml}
          titulo={titulo}
          compasesPorLinea={compasesPorLinea}
          lineasPorPagina={lineasPorPagina}
          totalCompases={totalCompases}
          colorearNotas={colorearNotas}
        />
      </main>
    </div>
  )
}
