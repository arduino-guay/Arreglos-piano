import {
  PASO_TRANSPOSICION_SEMITONOS,
  SEMITONOS_TRANSPOSICION_MAXIMOS,
  SEMITONOS_TRANSPOSICION_MINIMOS,
} from '../modelo/constantes'

const SIMBOLO_RESTAR = '−'
const SIMBOLO_SUMAR = '+'
const SUFIJO_SEMITONOS = 'st'

interface PropsControlesTransposicion {
  desplazamiento: number
  tonalidad: string | null
  puedeTransponer: boolean
  onCambiarTransposicion: (desplazamiento: number) => void
}

/**
 * Controles de transporte de tonalidad de la cabecera: suben o bajan la
 * partitura por semitonos y muestran la armadura resultante.
 * @param props Desplazamiento actual, tonalidad resultante y callback de cambio.
 * @returns Grupo de controles de transposición.
 */
export function ControlesTransposicion({
  desplazamiento,
  tonalidad,
  puedeTransponer,
  onCambiarTransposicion,
}: PropsControlesTransposicion) {
  const puedeBajar = puedeTransponer && desplazamiento > SEMITONOS_TRANSPOSICION_MINIMOS
  const puedeSubir = puedeTransponer && desplazamiento < SEMITONOS_TRANSPOSICION_MAXIMOS
  const signo = desplazamiento > 0 ? SIMBOLO_SUMAR : ''
  const textoDesplazamiento = `${signo}${desplazamiento} ${SUFIJO_SEMITONOS}`

  return (
    <div className="transposicion-cabecera" role="group" aria-label="Transposición">
      <span className="transposicion-etiqueta">Transponer</span>
      <div className="transposicion-mando">
        <button
          type="button"
          className="tempo"
          onClick={() => onCambiarTransposicion(desplazamiento - PASO_TRANSPOSICION_SEMITONOS)}
          disabled={!puedeBajar}
          aria-label="Bajar un semitono"
          title="Bajar un semitono"
        >
          {SIMBOLO_RESTAR}
        </button>
        <span
          className="transposicion-valor"
          aria-live="polite"
          title={tonalidad ? `Tonalidad resultante: ${tonalidad}` : undefined}
        >
          {textoDesplazamiento}
          {tonalidad ? ` · ${tonalidad}` : ''}
        </span>
        <button
          type="button"
          className="tempo"
          onClick={() => onCambiarTransposicion(desplazamiento + PASO_TRANSPOSICION_SEMITONOS)}
          disabled={!puedeSubir}
          aria-label="Subir un semitono"
          title="Subir un semitono"
        >
          {SIMBOLO_SUMAR}
        </button>
      </div>
    </div>
  )
}
