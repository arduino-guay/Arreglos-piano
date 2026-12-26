import {
  CANTIDADES_NOTAS_ACORDE,
  DENSIDADES_ACOMPANAMIENTO,
  obtenerPatronAcompanamiento,
  PATRONES_ACOMPANAMIENTO,
  patronAdmiteDensidad,
  type CantidadNotasAcorde,
  type DensidadAcompanamiento,
  type ModoManoIzquierda,
  type PatronAcompanamiento,
} from '../acompanamiento/chordToAccompaniment'
import type { PropuestaArmonica } from '../armonia/melodyHarmonizer'
import type { Hand, ScoreModel, VistaPartitura } from '../modelo/tipos'
import type {
  IdPerfilDificultad,
  IdRegla,
  ManosActivas,
  PerfilDificultad,
  ReglasActivas,
} from '../simplificacion/perfiles'
import { RevisorCifrado } from './RevisorCifrado'

const ETIQUETAS_MODO_MANO: readonly { id: ModoManoIzquierda; etiqueta: string }[] = [
  { id: 'sustituir', etiqueta: 'Sustituir mano izquierda' },
  { id: 'anadir', etiqueta: 'Añadir voz de acompañamiento' },
]

const REGLAS_NIVELADOR: readonly { id: IdRegla; etiqueta: string }[] = [
  { id: 'removeOrnaments', etiqueta: 'Quitar adornos' },
  { id: 'collapseArpeggios', etiqueta: 'Colapsar arpegios' },
  { id: 'reduceChordDensity', etiqueta: 'Reducir densidad' },
  { id: 'constrainHandRange', etiqueta: 'Limitar extensión y saltos' },
  { id: 'estabilizarRitmo', etiqueta: 'Estabilizar ritmo' },
]

interface PropsPanelControl {
  partitura: ScoreModel | null
  vista: VistaPartitura
  perfiles: readonly PerfilDificultad[]
  perfilActivo: PerfilDificultad
  reglasActivas: ReglasActivas
  manosActivas: ManosActivas
  tieneAcordes: boolean
  tieneManoIzquierda: boolean
  acompanamientoActivo: boolean
  anotarAcordes: boolean
  patronAcompanamiento: PatronAcompanamiento
  cantidadNotasAcorde: CantidadNotasAcorde
  densidadAcompanamiento: DensidadAcompanamiento
  modoAcompanamiento: ModoManoIzquierda
  propuestasArmonicas: readonly PropuestaArmonica[]
  seleccionCifrado: Readonly<Record<number, string>>
  onCambiarPerfil: (id: IdPerfilDificultad) => void
  onAlternarRegla: (regla: IdRegla, activa: boolean) => void
  onAlternarMano: (mano: Hand, activa: boolean) => void
  onAlternarAcompanamiento: (activo: boolean) => void
  onAlternarAnotarAcordes: (activo: boolean) => void
  onCambiarPatron: (patron: PatronAcompanamiento) => void
  onCambiarCantidadNotas: (cantidad: CantidadNotasAcorde) => void
  onCambiarDensidad: (densidad: DensidadAcompanamiento) => void
  onCambiarModo: (modo: ModoManoIzquierda) => void
  onSeleccionarCifrado: (indice: number, symbol: string) => void
  onAceptarSugerencia: () => void
}

/**
 * Barra lateral editorial con la ficha básica de la partitura y el nivelador
 * de dificultad.
 * @param props Estado y callbacks gestionados por `App`.
 * @returns Panel lateral de controles.
 */
export function PanelControl({
  partitura,
  vista,
  perfiles,
  perfilActivo,
  reglasActivas,
  manosActivas,
  tieneAcordes,
  tieneManoIzquierda,
  acompanamientoActivo,
  anotarAcordes,
  patronAcompanamiento,
  cantidadNotasAcorde,
  densidadAcompanamiento,
  modoAcompanamiento,
  propuestasArmonicas,
  seleccionCifrado,
  onCambiarPerfil,
  onAlternarRegla,
  onAlternarMano,
  onAlternarAcompanamiento,
  onAlternarAnotarAcordes,
  onCambiarPatron,
  onCambiarCantidadNotas,
  onCambiarDensidad,
  onCambiarModo,
  onSeleccionarCifrado,
  onAceptarSugerencia,
}: PropsPanelControl) {
  const primeraMedida = partitura?.measures[0]
  const compasTexto = primeraMedida
    ? `${primeraMedida.timeSignature[0]}/${primeraMedida.timeSignature[1]}`
    : '—'
  const armaduraTexto = primeraMedida?.keySignature ?? '—'
  const patronSeleccionado = obtenerPatronAcompanamiento(patronAcompanamiento)
  const disponible = Boolean(partitura)
  const fuenteCifrado = tieneAcordes
    ? propuestasArmonicas.length > 0
      ? 'Usa el cifrado existente y armoniza los compases sin acordes.'
      : 'Usa el cifrado de la partitura.'
    : 'Armoniza la melodía y la mano izquierda actual.'
  const accionMano =
    modoAcompanamiento === 'anadir'
      ? tieneManoIzquierda
        ? 'Añade una voz nueva sin borrar la mano izquierda.'
        : 'Crea la mano izquierda, que no existe en la partitura.'
      : tieneManoIzquierda
        ? 'Sustituye la mano izquierda existente.'
        : 'Crea la mano izquierda, que no existe en la partitura.'
  const estadoAcompanamiento = !partitura
    ? 'Sin partitura cargada.'
    : acompanamientoActivo
      ? `${fuenteCifrado} ${accionMano}`
      : anotarAcordes
        ? 'Añade el cifrado propuesto sobre el acompañamiento actual sin modificar las notas.'
        : patronSeleccionado.descripcion

  return (
    <aside className="lateral" aria-label="Controles de la partitura">
      <section className="bloque">
        <h2 className="titulo-bloque">
          Partitura <em>{vista === 'simplificada' ? 'Simplificada' : 'Original'}</em>
        </h2>
        {partitura ? (
          <>
            <div className="metrica">
              <span>Tempo</span>
              <span className="metrica-valor">{partitura.tempoBpm} BPM</span>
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
          Nivelador <em>Perfil</em>
        </h2>
        <div className="manos" role="group" aria-label="Manos afectadas por las reglas">
          <label className="regla">
            <input
              type="checkbox"
              checked={manosActivas.left}
              onChange={(evento) => onAlternarMano('left', evento.currentTarget.checked)}
            />
            <span>Mano Izq</span>
          </label>
          <label className="regla">
            <input
              type="checkbox"
              checked={manosActivas.right}
              onChange={(evento) => onAlternarMano('right', evento.currentTarget.checked)}
            />
            <span>Mano Der</span>
          </label>
        </div>
        <div className="perfiles" role="group" aria-label="Perfil de dificultad">
          {perfiles.map((perfil) => {
            const activo = perfil.id === perfilActivo.id
            return (
              <button
                key={perfil.id}
                type="button"
                className={`perfil${activo ? ' activo' : ''}`}
                aria-pressed={activo}
                title={perfil.descripcion}
                onClick={() => onCambiarPerfil(perfil.id)}
              >
                {perfil.nombre}
              </button>
            )
          })}
        </div>
        <p className="perfil-descripcion">{perfilActivo.descripcion}</p>
        <div className="reglas" role="group" aria-label="Reglas de simplificación">
          {REGLAS_NIVELADOR.map((regla) => (
            <label key={regla.id} className="regla">
              <input
                type="checkbox"
                checked={reglasActivas[regla.id]}
                onChange={(evento) => onAlternarRegla(regla.id, evento.currentTarget.checked)}
              />
              <span>{regla.etiqueta}</span>
            </label>
          ))}
        </div>
      </section>

      <section className="bloque">
        <h2 className="titulo-bloque">
          Acompañamiento <em>Mano izquierda</em>
        </h2>
        <label className="regla">
          <input
            type="checkbox"
            checked={acompanamientoActivo}
            disabled={!disponible}
            onChange={(evento) => onAlternarAcompanamiento(evento.currentTarget.checked)}
          />
          <span>Acompañar mano izquierda con acordes</span>
        </label>
        {!acompanamientoActivo && !tieneAcordes && (
          <label className="regla">
            <input
              type="checkbox"
              checked={anotarAcordes}
              disabled={!disponible}
              onChange={(evento) => onAlternarAnotarAcordes(evento.currentTarget.checked)}
            />
            <span>Añadir cifrado basado en el acompañamiento actual</span>
          </label>
        )}
        <label className="campo-opcion">
          <span>Acción en la mano izquierda</span>
          <select
            className="selector-patron"
            value={modoAcompanamiento}
            disabled={!disponible}
            onChange={(evento) =>
              onCambiarModo(evento.currentTarget.value as ModoManoIzquierda)
            }
          >
            {ETIQUETAS_MODO_MANO.map((modo) => (
              <option key={modo.id} value={modo.id}>
                {modo.etiqueta}
              </option>
            ))}
          </select>
        </label>
        <label className="campo-opcion">
          <span>Nº de notas</span>
          <select
            className="selector-patron"
            value={cantidadNotasAcorde}
            disabled={!disponible}
            onChange={(evento) =>
              onCambiarCantidadNotas(evento.currentTarget.value as CantidadNotasAcorde)
            }
          >
            {CANTIDADES_NOTAS_ACORDE.map((cantidad) => (
              <option key={cantidad.id} value={cantidad.id}>
                {cantidad.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="campo-opcion">
          <span>Patrón de acompañamiento</span>
          <select
            className="selector-patron"
            value={patronAcompanamiento}
            disabled={!disponible}
            onChange={(evento) =>
              onCambiarPatron(evento.currentTarget.value as PatronAcompanamiento)
            }
          >
            {PATRONES_ACOMPANAMIENTO.map((patron) => (
              <option key={patron.id} value={patron.id}>
                {patron.nombre}
              </option>
            ))}
          </select>
        </label>
        {patronAdmiteDensidad(patronAcompanamiento) && (
          <label className="campo-opcion">
            <span>Densidad del acompañamiento</span>
            <select
              className="selector-patron"
              value={densidadAcompanamiento}
              disabled={!disponible}
              onChange={(evento) =>
                onCambiarDensidad(evento.currentTarget.value as DensidadAcompanamiento)
              }
            >
              {DENSIDADES_ACOMPANAMIENTO.map((densidad) => (
                <option key={densidad.id} value={densidad.id}>
                  {densidad.nombre}
                </option>
              ))}
            </select>
          </label>
        )}
        <p className="perfil-descripcion">{estadoAcompanamiento}</p>
        {(acompanamientoActivo || anotarAcordes) && (
          <RevisorCifrado
            propuestas={propuestasArmonicas}
            seleccion={seleccionCifrado}
            onSeleccionar={onSeleccionarCifrado}
            onAceptarSugerencia={onAceptarSugerencia}
          />
        )}
      </section>
    </aside>
  )
}
