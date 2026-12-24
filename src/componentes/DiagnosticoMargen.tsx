import type { DiagnosticoDificultad, TipoEntrada } from '../analisis/diagnostico'
import type { ResultadoValidacionMetrica } from '../validacion/validadorMetrico'

const DECIMALES_DENSIDAD = 1

const ETIQUETAS_TIPO_ENTRADA: Record<TipoEntrada, string> = {
  dos_manos: 'Dos manos',
  melodia_con_acordes: 'Melodía + cifrado',
  solo_melodia: 'Melodía sola',
}

interface FilaDiagnostico {
  etiqueta: string
  original: string
  actual: string
}

interface PropsDiagnosticoMargen {
  diagnosticoOriginal: DiagnosticoDificultad | null
  diagnosticoSimplificado: DiagnosticoDificultad | null
  validacion: ResultadoValidacionMetrica | null
}

/**
 * Construye las filas de la tabla comparativa de diagnóstico antes/después.
 * @param original Diagnóstico de la partitura original.
 * @param actual Diagnóstico de la vista nivelada.
 * @returns Filas con etiqueta y valores formateados.
 */
function crearFilasDiagnostico(
  original: DiagnosticoDificultad,
  actual: DiagnosticoDificultad,
): FilaDiagnostico[] {
  const densidad = (valor: number): string => valor.toFixed(DECIMALES_DENSIDAD)
  return [
    { etiqueta: 'Notas', original: String(original.notas), actual: String(actual.notas) },
    { etiqueta: 'Adornos', original: String(original.adornos), actual: String(actual.adornos) },
    {
      etiqueta: 'Densidad prom.',
      original: densidad(original.densidadArmonicaPromedio),
      actual: densidad(actual.densidadArmonicaPromedio),
    },
    {
      etiqueta: 'Densidad máx.',
      original: String(original.densidadArmonicaMaxima),
      actual: String(actual.densidadArmonicaMaxima),
    },
    {
      etiqueta: 'Ritmo',
      original: String(original.complejidadRitmica),
      actual: String(actual.complejidadRitmica),
    },
    {
      etiqueta: 'Apertura',
      original: `${original.aperturaMaximaSemitonos} st`,
      actual: `${actual.aperturaMaximaSemitonos} st`,
    },
    {
      etiqueta: 'Salto máx.',
      original: `${original.saltoMaximoSemitonos} st`,
      actual: `${actual.saltoMaximoSemitonos} st`,
    },
    {
      etiqueta: 'Alteraciones',
      original: String(original.alteracionesArmadura),
      actual: String(actual.alteracionesArmadura),
    },
  ]
}

/**
 * Datos de análisis de la partitura en la columna derecha: comparativa de
 * diagnóstico antes/después y estado de integridad métrica (RNF-01).
 * @param props Diagnósticos de ambas vistas y resultado de validación métrica.
 * @returns Secciones de diagnóstico e integridad métrica.
 */
export function DiagnosticoMargen({
  diagnosticoOriginal,
  diagnosticoSimplificado,
  validacion,
}: PropsDiagnosticoMargen) {
  const compasesValidos = validacion
    ? validacion.compases.filter((compas) => compas.esValido).length
    : 0
  const totalIncidencias = validacion?.incidencias.length ?? 0

  return (
    <>
      <section className="bloque-margen">
        <h2>
          Diagnóstico <em>Antes / Después</em>
        </h2>
        {diagnosticoOriginal && diagnosticoSimplificado ? (
          <>
            <table className="comparativa">
              <thead>
                <tr>
                  <th scope="col">Métrica</th>
                  <th scope="col">Orig.</th>
                  <th scope="col">Nivel</th>
                </tr>
              </thead>
              <tbody>
                {crearFilasDiagnostico(diagnosticoOriginal, diagnosticoSimplificado).map(
                  (fila) => (
                    <tr key={fila.etiqueta}>
                      <th scope="row">{fila.etiqueta}</th>
                      <td>{fila.original}</td>
                      <td className="comparativa-actual">{fila.actual}</td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
            <p className="comparativa-tipo">
              Entrada: {ETIQUETAS_TIPO_ENTRADA[diagnosticoOriginal.tipoEntrada]} ·{' '}
              {diagnosticoOriginal.tonalidad}
            </p>
          </>
        ) : (
          <p className="estado-audio">Sin diagnóstico disponible.</p>
        )}
      </section>

      <section className="bloque-margen">
        <h2>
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
    </>
  )
}
