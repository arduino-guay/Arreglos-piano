import type { ScoreModel, VelocidadReproduccion } from '../modelo/tipos'
import { ControlesBalance } from './ControlesBalance'
import { ControlesColoreado } from './ControlesColoreado'
import { ControlesReproduccion } from './ControlesReproduccion'
import { ControlesTransposicion } from './ControlesTransposicion'

interface PropsCabeceraAplicacion {
  partitura: ScoreModel | null
  nombreArchivo: string
  hayMusicXml: boolean
  reproduciendo: boolean
  cargandoAudio: boolean
  errorAudio: string | null
  velocidad: VelocidadReproduccion
  balance: number
  colorearNotas: boolean
  transposicion: number
  onCargarArchivo: (archivo: File) => void
  onDescargarMusicXml: () => void
  onAlternarReproduccion: () => void
  onCambiarVelocidad: (velocidad: VelocidadReproduccion) => void
  onCambiarBalance: (balance: number) => void
  onCambiarColoreado: (colorear: boolean) => void
  onCambiarTransposicion: (desplazamiento: number) => void
}

/**
 * Cabecera fija con la marca, la identificación del archivo, los controles de
 * transposición, reproducción, balance de volumen y coloreado, y las acciones
 * de apertura y exportación del MusicXML.
 * @param props Datos de la partitura y callbacks de archivo, transposición, reproducción, balance y coloreado.
 * @returns Elemento `<header>` de la aplicación.
 */
export function CabeceraAplicacion({
  partitura,
  nombreArchivo,
  hayMusicXml,
  reproduciendo,
  cargandoAudio,
  errorAudio,
  velocidad,
  balance,
  colorearNotas,
  transposicion,
  onCargarArchivo,
  onDescargarMusicXml,
  onAlternarReproduccion,
  onCambiarVelocidad,
  onCambiarBalance,
  onCambiarColoreado,
  onCambiarTransposicion,
}: PropsCabeceraAplicacion) {
  const descripcionArchivo = partitura
    ? `${partitura.title} · ${nombreArchivo}`
    : nombreArchivo || 'Sin archivo'
  const puedeReproducir = Boolean(partitura) && !cargandoAudio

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

      <div className="herramientas-cabecera">
        <ControlesTransposicion
          desplazamiento={transposicion}
          tonalidad={partitura?.measures[0]?.keySignature ?? null}
          puedeTransponer={Boolean(partitura)}
          onCambiarTransposicion={onCambiarTransposicion}
        />

        <ControlesReproduccion
          reproduciendo={reproduciendo}
          cargandoAudio={cargandoAudio}
          errorAudio={errorAudio}
          velocidad={velocidad}
          puedeReproducir={puedeReproducir}
          onAlternarReproduccion={onAlternarReproduccion}
          onCambiarVelocidad={onCambiarVelocidad}
        />

        <ControlesBalance balance={balance} onCambiarBalance={onCambiarBalance} />

        <ControlesColoreado
          colorearNotas={colorearNotas}
          onCambiarColoreado={onCambiarColoreado}
        />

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
      </div>
    </header>
  )
}
