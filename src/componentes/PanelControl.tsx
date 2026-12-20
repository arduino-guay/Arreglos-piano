import {
  PORCENTAJE_COMPLETO,
  VELOCIDADES_REPRODUCCION,
} from '../modelo/constantes'
import { LEYENDA_COLORES_NOTAS } from './coloreadoNotas'
import { formatearDuracion } from '../modelo/formato'
import type { ScoreModel, VelocidadReproduccion } from '../modelo/tipos'
import type { ResultadoValidacionMetrica } from '../validacion/validadorMetrico'

interface PropsPanelControl {
  partitura: ScoreModel | null
  validacion: ResultadoValidacionMetrica | null
  reproduciendo: boolean
  cargandoAudio: boolean
  errorAudio: string | null
  velocidad: VelocidadReproduccion
  duracionTotalSegundos: number
  colorearNotas: boolean
  onAlternarReproduccion: () => void
  onCambiarVelocidad: (velocidad: VelocidadReproduccion) => void
  onCambiarColoreado: (colorear: boolean) => void
}

/**
 * Barra lateral editorial con la ficha de la partitura, el estado de integridad
 * métrica y los controles de reproducción y velocidad.
 * @param props Estado y callbacks gestionados por `App`.
 * @returns Panel lateral de controles.
 */
export function PanelControl({
  partitura,
  validacion,
  reproduciendo,
  cargandoAudio,
  errorAudio,
  velocidad,
  duracionTotalSegundos,
  colorearNotas,
  onAlternarReproduccion,
  onCambiarVelocidad,
  onCambiarColoreado,
}: PropsPanelControl) {
  const totalCompases = partitura?.measures.length ?? 0
  const totalNotas = partitura
    ? partitura.measures.reduce((suma, compas) => suma + compas.events.length, 0)
    : 0
  const primeraMedida = partitura?.measures[0]
  const compasTexto = primeraMedida
    ? `${primeraMedida.timeSignature[0]}/${primeraMedida.timeSignature[1]}`
    : '—'
  const armaduraTexto = primeraMedida?.keySignature ?? '—'
  const compasesValidos = validacion
    ? validacion.compases.filter((compas) => compas.esValido).length
    : 0
  const totalIncidencias = validacion?.incidencias.length ?? 0
  const puedeReproducir = Boolean(partitura) && !cargandoAudio

  return (
    <aside className="lateral" aria-label="Controles de la partitura">
      <section className="bloque">
        <h2 className="titulo-bloque">
          Partitura <em>Original</em>
        </h2>
        {partitura ? (
          <>
            <div className="metrica">
              <span>Compases</span>
              <span className="metrica-valor">{totalCompases}</span>
            </div>
            <div className="metrica">
              <span>Notas</span>
              <span className="metrica-valor">{totalNotas}</span>
            </div>
            <div className="metrica">
              <span>Tempo</span>
              <span className="metrica-valor">{partitura.tempoBpm} BPM</span>
            </div>
            <div className="metrica">
              <span>Duración</span>
              <span className="metrica-valor">{formatearDuracion(duracionTotalSegundos)}</span>
            </div>
            <div className="metrica">
              <span>Compás</span>
              <span className="metrica-valor">{compasTexto}</span>
            </div>
            <div className="metrica">
              <span>Armadura</span>
              <span className="metrica-valor">{armaduraTexto}</span>
            </div>
          </>
        ) : (
          <p className="estado-audio">Sin partitura cargada.</p>
        )}
      </section>

      <section className="bloque">
        <h2 className="titulo-bloque">
          Integridad métrica <em>RNF-01</em>
        </h2>
        {validacion ? (
          <>
            <div className="metrica">
              <span>Compases válidos</span>
              <span className={`metrica-valor${validacion.esValido ? '' : ' acento'}`}>
                {compasesValidos} / {validacion.compases.length}
              </span>
            </div>
            <div className="metrica">
              <span>Incidencias</span>
              <span className={`metrica-valor${totalIncidencias > 0 ? ' acento' : ''}`}>
                {totalIncidencias}
              </span>
            </div>
          </>
        ) : (
          <p className="estado-audio">Sin datos de validación.</p>
        )}
      </section>

      <section className="bloque">
        <h2 className="titulo-bloque">
          Colores <em>Por nota</em>
        </h2>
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
      </section>

      <section className="bloque">
        <h2 className="titulo-bloque">
          Reproducción <em>Sin afinación</em>
        </h2>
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
              <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                <rect x="3" y="2.5" width="3.5" height="11" rx="0.4" />
                <rect x="9.5" y="2.5" width="3.5" height="11" rx="0.4" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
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
          <p className="estado-audio error" role="alert">
            {errorAudio}
          </p>
        )}
      </section>
    </aside>
  )
}
