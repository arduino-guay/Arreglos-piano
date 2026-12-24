import { PORCENTAJE_COMPLETO, VELOCIDADES_REPRODUCCION } from '../modelo/constantes'
import type { VelocidadReproduccion } from '../modelo/tipos'

const VIEWBOX_ICONO_REPRODUCCION = '0 0 16 16'
const TAMANO_ICONO_REPRODUCCION = 12

interface PropsControlesReproduccion {
  reproduciendo: boolean
  cargandoAudio: boolean
  errorAudio: string | null
  velocidad: VelocidadReproduccion
  puedeReproducir: boolean
  onAlternarReproduccion: () => void
  onCambiarVelocidad: (velocidad: VelocidadReproduccion) => void
}

/**
 * Controles de reproducción de la cabecera: botón de play/pausa, selector de
 * velocidad sin cambio de afinación y avisos de carga o error del piano.
 * @param props Estado de reproducción y callbacks gestionados por `App`.
 * @returns Grupo de controles de reproducción siempre visible.
 */
export function ControlesReproduccion({
  reproduciendo,
  cargandoAudio,
  errorAudio,
  velocidad,
  puedeReproducir,
  onAlternarReproduccion,
  onCambiarVelocidad,
}: PropsControlesReproduccion) {
  return (
    <div className="reproductor-cabecera" role="group" aria-label="Reproducción">
      <div className="reproductor">
        <button
          type="button"
          className="boton-play"
          onClick={onAlternarReproduccion}
          disabled={!puedeReproducir}
          aria-label={reproduciendo ? 'Pausar' : 'Reproducir'}
          title={reproduciendo ? 'Pausar' : 'Reproducir'}
        >
          {reproduciendo ? (
            <svg
              aria-hidden="true"
              viewBox={VIEWBOX_ICONO_REPRODUCCION}
              width={TAMANO_ICONO_REPRODUCCION}
              height={TAMANO_ICONO_REPRODUCCION}
              fill="currentColor"
            >
              <rect x="3" y="2.5" width="3.5" height="11" rx="0.4" />
              <rect x="9.5" y="2.5" width="3.5" height="11" rx="0.4" />
            </svg>
          ) : (
            <svg
              aria-hidden="true"
              viewBox={VIEWBOX_ICONO_REPRODUCCION}
              width={TAMANO_ICONO_REPRODUCCION}
              height={TAMANO_ICONO_REPRODUCCION}
              fill="currentColor"
            >
              <path d="M4.5 2.6v10.8a.5.5 0 0 0 .77.42l8.3-5.4a.5.5 0 0 0 0-.84l-8.3-5.4a.5.5 0 0 0-.77.42Z" />
            </svg>
          )}
        </button>
        <div className="tempos" role="group" aria-label="Velocidad de reproducción">
          {VELOCIDADES_REPRODUCCION.map((valor) => {
            const activo = valor === velocidad
            return (
              <button
                key={valor}
                type="button"
                className={`tempo${activo ? ' activo' : ''}`}
                aria-pressed={activo}
                onClick={() => onCambiarVelocidad(valor)}
                disabled={cargandoAudio}
              >
                {Math.round(valor * PORCENTAJE_COMPLETO)}%
              </button>
            )
          })}
        </div>
      </div>
      {cargandoAudio && (
        <p className="estado-audio" role="status">
          Cargando piano…
        </p>
      )}
      {errorAudio && (
        <p className="estado-audio error" role="alert" title={errorAudio}>
          {errorAudio}
        </p>
      )}
    </div>
  )
}
