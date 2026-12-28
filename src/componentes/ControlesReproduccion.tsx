import { useEffect, useState } from 'react'
import { acotarTempoReproduccion } from '../audio/tiempoReproduccion'
import {
  PASO_TEMPO_REPRODUCCION_BPM,
  TEMPO_REPRODUCCION_MAXIMO_BPM,
  TEMPO_REPRODUCCION_MINIMO_BPM,
} from '../modelo/constantes'

const VIEWBOX_ICONO_REPRODUCCION = '0 0 16 16'
const TAMANO_ICONO_REPRODUCCION = 12

interface PropsControlesReproduccion {
  reproduciendo: boolean
  cargandoAudio: boolean
  errorAudio: string | null
  tempoBpm: number
  puedeReproducir: boolean
  onAlternarReproduccion: () => void
  onCambiarTempoBpm: (bpm: number) => void
}

/**
 * Controles de reproducción de la cabecera: botón de play/pausa, control de
 * tempo en BPM (deslizador y campo numérico acotados a los límites normales,
 * sin cambio de afinación) y avisos de carga o error del piano.
 * @param props Estado de reproducción y callbacks gestionados por `App`.
 * @returns Grupo de controles de reproducción siempre visible.
 */
export function ControlesReproduccion({
  reproduciendo,
  cargandoAudio,
  errorAudio,
  tempoBpm,
  puedeReproducir,
  onAlternarReproduccion,
  onCambiarTempoBpm,
}: PropsControlesReproduccion) {
  // Borrador del campo numérico: permite teclear valores intermedios sin que el
  // acotado salte en cada pulsación; solo se confirma al salir del campo.
  const [borradorTempo, setBorradorTempo] = useState(String(tempoBpm))

  useEffect(() => {
    setBorradorTempo(String(tempoBpm))
  }, [tempoBpm])

  /** Confirma el texto tecleado aplicando los límites normales o restaura el valor vigente. */
  const confirmarBorrador = (): void => {
    const numero = Number(borradorTempo)
    const acotado =
      borradorTempo.trim() !== '' && Number.isFinite(numero)
        ? acotarTempoReproduccion(numero)
        : tempoBpm
    onCambiarTempoBpm(acotado)
    setBorradorTempo(String(acotado))
  }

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
        <div className="tempo-cabecera" role="group" aria-label="Tempo de reproducción">
          <span className="tempo-etiqueta">Tempo</span>
          <div className="tempo-mando">
            <input
              type="range"
              className="tempo-deslizante"
              min={TEMPO_REPRODUCCION_MINIMO_BPM}
              max={TEMPO_REPRODUCCION_MAXIMO_BPM}
              step={PASO_TEMPO_REPRODUCCION_BPM}
              value={tempoBpm}
              onChange={(evento) => onCambiarTempoBpm(Number(evento.currentTarget.value))}
              disabled={cargandoAudio}
              aria-label="Tempo de reproducción"
              aria-valuetext={`${tempoBpm} BPM`}
              title={`Tempo de reproducción: ${tempoBpm} BPM`}
            />
            <input
              type="number"
              className="tempo-numero"
              min={TEMPO_REPRODUCCION_MINIMO_BPM}
              max={TEMPO_REPRODUCCION_MAXIMO_BPM}
              step={PASO_TEMPO_REPRODUCCION_BPM}
              value={borradorTempo}
              onChange={(evento) => setBorradorTempo(evento.currentTarget.value)}
              onBlur={confirmarBorrador}
              onKeyDown={(evento) => {
                if (evento.key === 'Enter') evento.currentTarget.blur()
              }}
              disabled={cargandoAudio}
              aria-label="Tempo en pulsos por minuto"
            />
            <span className="tempo-unidad" aria-hidden="true">
              BPM
            </span>
          </div>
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
