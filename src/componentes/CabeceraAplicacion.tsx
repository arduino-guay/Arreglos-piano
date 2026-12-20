import type { ScoreModel } from '../modelo/tipos'

interface PropsCabeceraAplicacion {
  partitura: ScoreModel | null
  nombreArchivo: string
  hayMusicXml: boolean
  onCargarArchivo: (archivo: File) => void
  onDescargarMusicXml: () => void
}

/**
 * Cabecera fija con la marca, la identificación del archivo y las acciones
 * de apertura y exportación del MusicXML re-serializado.
 * @param props Datos de la partitura y callbacks de archivo.
 * @returns Elemento `<header>` de la aplicación.
 */
export function CabeceraAplicacion({
  partitura,
  nombreArchivo,
  hayMusicXml,
  onCargarArchivo,
  onDescargarMusicXml,
}: PropsCabeceraAplicacion) {
  const descripcionArchivo = partitura
    ? `${partitura.title} · ${nombreArchivo}`
    : nombreArchivo || 'Sin archivo'

  return (
    <header className="cabecera">
      <div className="marca">
        Arreglos<em>-</em>piano
      </div>

      <div className="archivo" title={descripcionArchivo}>
        {partitura ? (
          <>
            <b>{partitura.title}</b> · {nombreArchivo}
          </>
        ) : (
          <>
            <b>Sin partitura</b>
            {nombreArchivo ? ` · ${nombreArchivo}` : ''}
          </>
        )}
      </div>

      <div className="acciones-cabecera">
        <label className="boton">
          <input
            type="file"
            accept=".musicxml,.xml,.mxl"
            className="sr-only"
            aria-label="Abrir archivo MusicXML o MXL"
            onChange={(evento) => {
              const archivo = evento.currentTarget.files?.[0]
              if (archivo) onCargarArchivo(archivo)
              evento.currentTarget.value = ''
            }}
          />
          Abrir archivo
        </label>
        <button
          type="button"
          className="boton primario"
          onClick={onDescargarMusicXml}
          disabled={!hayMusicXml}
        >
          Exportar MusicXML
        </button>
      </div>
    </header>
  )
}
