import type { PropuestaArmonica } from '../armonia/melodyHarmonizer'

interface PropsRevisorCifrado {
  /** Propuestas del armonizador para los compases sin cifrado. */
  propuestas: readonly PropuestaArmonica[]
  /** Cifrado elegido manualmente por índice de compás. */
  seleccion: Readonly<Record<number, string>>
  /** Actualiza el cifrado de un compás concreto. */
  onSeleccionar: (indice: number, symbol: string) => void
  /** Descarta las elecciones manuales y vuelve a la sugerencia global. */
  onAceptarSugerencia: () => void
}

/**
 * Lista editable del cifrado propuesto por el armonizador (RF-06.2).
 * Cada compás sin cifrado muestra hasta tres candidatos ordenados por puntuación.
 * @param props Propuestas, selección actual y callbacks de edición.
 * @returns Bloque de revisión del cifrado o `null` si no hay propuestas.
 */
export function RevisorCifrado({
  propuestas,
  seleccion,
  onSeleccionar,
  onAceptarSugerencia,
}: PropsRevisorCifrado) {
  if (propuestas.length === 0) return null
  const hayCambios = Object.keys(seleccion).length > 0

  return (
    <div className="revisor-cifrado">
      <div className="revisor-cifrado-cabecera">
        <span>Cifrado propuesto</span>
        <button
          type="button"
          className="boton-enlace"
          disabled={!hayCambios}
          onClick={onAceptarSugerencia}
        >
          Aceptar sugerencia
        </button>
      </div>
      <ul className="lista-cifrado">
        {propuestas.map((propuesta) => (
          <li key={propuesta.indice}>
            <span className="cifrado-compas">C{propuesta.numeroCompas}</span>
            <select
              className="selector-patron"
              aria-label={`Cifrado del compás ${propuesta.numeroCompas}`}
              value={seleccion[propuesta.indice] ?? propuesta.elegido}
              onChange={(evento) =>
                onSeleccionar(propuesta.indice, evento.currentTarget.value)
              }
            >
              {propuesta.candidatos.map((candidato) => (
                <option key={candidato.symbol} value={candidato.symbol}>
                  {candidato.symbol}
                </option>
              ))}
            </select>
          </li>
        ))}
      </ul>
    </div>
  )
}
