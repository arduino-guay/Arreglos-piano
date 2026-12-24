import { LEYENDA_COLORES_NOTAS } from './coloreadoNotas'

interface PropsControlesColoreado {
  colorearNotas: boolean
  onCambiarColoreado: (colorear: boolean) => void
}

/**
 * Interruptor de coloreado de notas y leyenda de colores para la cabecera.
 * @param props Estado del coloreado y callback de cambio.
 * @returns Controles de coloreado siempre visibles.
 */
export function ControlesColoreado({
  colorearNotas,
  onCambiarColoreado,
}: PropsControlesColoreado) {
  return (
    <div className="colores-cabecera" role="group" aria-label="Coloreado de notas">
      <label className="alternador">
        <input
          type="checkbox"
          className="sr-only"
          checked={colorearNotas}
          onChange={(evento) => onCambiarColoreado(evento.currentTarget.checked)}
        />
        <span className="alternador-pista" aria-hidden="true">
          <span className="alternador-mando" />
        </span>
        Colorear notas
      </label>
      <ul className="leyenda-colores" aria-label="Colores por nota">
        {LEYENDA_COLORES_NOTAS.map(({ letra, color }) => (
          <li key={letra}>
            <span className="leyenda-color" style={{ backgroundColor: color }} aria-hidden="true" />
            {letra}
          </li>
        ))}
      </ul>
    </div>
  )
}
