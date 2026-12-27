import { useEffect, useState, type FormEvent } from 'react'
import { normalizarSimboloAcorde } from '../armonia/analisisTonal'
import type { PropuestaArmonica } from '../armonia/melodyHarmonizer'
import { DECIMALES_PUNTUACION_CANDIDATO } from '../modelo/constantes'

interface PropsInspectorCifrado {
  /** Propuestas del armonizador por compás, con o sin cifrado original. */
  propuestas: readonly PropuestaArmonica[]
  /** Total de compases de la partitura para la navegación. */
  totalCompases: number
  /** Índice del compás marcado en la partitura o `null` si no hay ninguno. */
  indiceMarcado: number | null
  /** Cifrado elegido a mano por índice de compás. */
  seleccion: Readonly<Record<number, string>>
  /** Hay algún cambio manual que se puede descartar. */
  hayCambios: boolean
  /** Hay pasos disponibles en el historial de deshacer. */
  puedeDeshacer: boolean
  /** Marca un compás en la partitura y mueve el cursor a su inicio. */
  onMarcarCompas: (indice: number) => void
  /** Fija un cifrado manual para un compás. */
  onCambiarCifrado: (indice: number, symbol: string) => void
  /** Elimina el cambio manual de un compás. */
  onRestablecerCompas: (indice: number) => void
  /** Deshace el último cambio de cifrado. */
  onDeshacer: () => void
  /** Descarta todos los cambios manuales. */
  onDescartarCambios: () => void
}

/**
 * Inspector para cambiar el cifrado del compás marcado en la partitura: muestra
 * las alternativas propuestas con su puntuación, acepta un cifrado libre
 * validado con `tonal` y permite volver a la propuesta o deshacer cambios.
 * @param props Propuestas, selección manual y callbacks de edición.
 * @returns Bloque inspector para el margen derecho de la partitura.
 */
export function InspectorCifrado({
  propuestas,
  totalCompases,
  indiceMarcado,
  seleccion,
  hayCambios,
  puedeDeshacer,
  onMarcarCompas,
  onCambiarCifrado,
  onRestablecerCompas,
  onDeshacer,
  onDescartarCambios,
}: PropsInspectorCifrado) {
  const [cifradoLibre, setCifradoLibre] = useState('')
  const [error, setError] = useState<string | null>(null)

  // Al cambiar de compás se limpia el texto libre y el error de validación anterior.
  useEffect(() => {
    setCifradoLibre('')
    setError(null)
  }, [indiceMarcado])

  const propuesta =
    indiceMarcado === null
      ? undefined
      : propuestas.find((candidata) => candidata.indice === indiceMarcado)
  const numeroCompas =
    propuesta?.numeroCompas ?? (indiceMarcado !== null ? indiceMarcado + 1 : 0)
  const cifradoActual =
    indiceMarcado === null ? null : (seleccion[indiceMarcado] ?? propuesta?.elegido ?? null)
  const modificado = indiceMarcado !== null && indiceMarcado in seleccion
  const estado = propuesta
    ? modificado
      ? 'Elegido por ti'
      : propuesta.existente
        ? 'Cifrado original'
        : 'Propuesta automática'
    : 'Sin propuesta automática'
  const primerCompasEditable = propuestas[0]?.indice ?? 0
  const etiquetaRestablecer = propuesta
    ? propuesta.existente
      ? 'Volver al original'
      : 'Volver a la propuesta'
    : 'Quitar acorde'

  /**
   * Valida el cifrado escrito a mano y lo aplica al compás marcado.
   * @param evento Envío del formulario.
   */
  const aplicarCifradoLibre = (evento: FormEvent<HTMLFormElement>): void => {
    evento.preventDefault()
    if (indiceMarcado === null) return
    const simbolo = normalizarSimboloAcorde(cifradoLibre)
    if (!simbolo) {
      const texto = cifradoLibre.trim() || 'vacío'
      setError(`No se reconoce «${texto}». Prueba con C, Am, G7 o F/A.`)
      return
    }
    onCambiarCifrado(indiceMarcado, simbolo)
    setCifradoLibre('')
    setError(null)
  }

  return (
    <section className="inspector-cifrado" aria-labelledby="inspector-cifrado-titulo">
      <div className="inspector-cifrado-cabecera">
        <h2 id="inspector-cifrado-titulo">Inspector de cifrado</h2>
        <button
          type="button"
          className="boton-enlace"
          disabled={!puedeDeshacer}
          onClick={onDeshacer}
        >
          Deshacer
        </button>
      </div>

      {indiceMarcado === null ? (
        <>
          <p className="inspector-ayuda">
            Haz clic en un compás de la partitura para ver y cambiar su acorde.
          </p>
          <button
            type="button"
            className="boton boton-pequeno"
            onClick={() => onMarcarCompas(primerCompasEditable)}
          >
            Editar compás {propuestas[0]?.numeroCompas ?? 1}
          </button>
        </>
      ) : (
        <>
          <div className="inspector-nav">
            <span className="inspector-compas">
              Compás {numeroCompas} <em>de {totalCompases}</em>
            </span>
            <div className="inspector-flechas">
              <button
                type="button"
                className="boton-flecha"
                aria-label="Compás anterior"
                disabled={indiceMarcado <= 0}
                onClick={() => onMarcarCompas(indiceMarcado - 1)}
              >
                ‹
              </button>
              <button
                type="button"
                className="boton-flecha"
                aria-label="Compás siguiente"
                disabled={indiceMarcado >= totalCompases - 1}
                onClick={() => onMarcarCompas(indiceMarcado + 1)}
              >
                ›
              </button>
            </div>
          </div>

          <p className="inspector-actual" aria-live="polite">
            <strong className="inspector-acorde">{cifradoActual ?? 'Sin acorde'}</strong>
            <span className="inspector-estado">{estado}</span>
          </p>

          {propuesta && propuesta.candidatos.length > 0 && (
            <div
              className="inspector-grupo"
              role="group"
              aria-label={`Alternativas propuestas para el compás ${numeroCompas}`}
            >
              <span className="inspector-etiqueta">Alternativas propuestas</span>
              <div className="inspector-candidatos">
                {propuesta.candidatos.map((candidato) => {
                  const activo = candidato.symbol === cifradoActual
                  return (
                    <button
                      key={candidato.symbol}
                      type="button"
                      className={`candidato${activo ? ' activo' : ''}`}
                      aria-pressed={activo}
                      title="Puntuación del armonizador"
                      onClick={() => onCambiarCifrado(indiceMarcado, candidato.symbol)}
                    >
                      <b>{candidato.symbol}</b>
                      <span>
                        {candidato.puntuacion.toFixed(DECIMALES_PUNTUACION_CANDIDATO)}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          <form className="inspector-form" onSubmit={aplicarCifradoLibre}>
            <label className="inspector-etiqueta" htmlFor="cifrado-libre">
              Otro acorde
            </label>
            <div className="inspector-fila">
              <input
                id="cifrado-libre"
                className="inspector-entrada"
                type="text"
                value={cifradoLibre}
                placeholder="Ej.: G7"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={error !== null}
                aria-describedby={error ? 'cifrado-libre-error' : 'cifrado-libre-ayuda'}
                onChange={(evento) => {
                  setCifradoLibre(evento.currentTarget.value)
                  if (error) setError(null)
                }}
              />
              <button type="submit" className="boton boton-pequeno">
                Aplicar
              </button>
            </div>
            {error ? (
              <p id="cifrado-libre-error" role="alert" className="inspector-error">
                {error}
              </p>
            ) : (
              <p id="cifrado-libre-ayuda" className="inspector-ayuda">
                Cifrado americano: C, Am, G7, F/A…
              </p>
            )}
          </form>

          <div className="inspector-acciones">
            <button
              type="button"
              className="boton boton-pequeno"
              disabled={!modificado}
              onClick={() => onRestablecerCompas(indiceMarcado)}
            >
              {etiquetaRestablecer}
            </button>
          </div>
        </>
      )}

      <div className="inspector-acciones">
        <button
          type="button"
          className="boton boton-pequeno"
          disabled={!hayCambios}
          onClick={onDescartarCambios}
        >
          Restablecer todo
        </button>
      </div>
      <p className="inspector-ayuda">
        Cada cambio recalcula las propuestas de los compases siguientes.
      </p>
    </section>
  )
}
