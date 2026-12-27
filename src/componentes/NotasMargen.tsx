import type { ReactNode } from 'react'
import type { DiagnosticoDificultad } from '../analisis/diagnostico'
import { MAXIMO_INCIDENCIAS_MARGEN } from '../modelo/constantes'
import type { ScoreModel } from '../modelo/tipos'
import type { ResultadoValidacionMetrica } from '../validacion/validadorMetrico'
import { DiagnosticoMargen } from './DiagnosticoMargen'

interface PropsNotasMargen {
  partitura: ScoreModel | null
  validacion: ResultadoValidacionMetrica | null
  diagnosticoOriginal: DiagnosticoDificultad | null
  diagnosticoSimplificado: DiagnosticoDificultad | null
  /** Contenido fijo que se muestra encima de las notas, como el inspector de cifrado. */
  children?: ReactNode
}

interface NotaMargen {
  titulo: string
  texto: string
  cambio?: boolean
}

/**
 * Columna editorial de notas al margen con la lectura real del MusicXML cargado:
 * estado métrico, estructura de voces y cifrado, más el detalle de incidencias,
 * el diagnóstico antes/después y la integridad métrica. Admite contenido fijo
 * encima de las notas (el inspector de cifrado), que no se desplaza con ellas.
 * @param props Partitura, validación, diagnósticos de ambas vistas y contenido fijo opcional.
 * @returns Columna `<aside>` de notas y datos.
 */
export function NotasMargen({
  partitura,
  validacion,
  diagnosticoOriginal,
  diagnosticoSimplificado,
  children,
}: PropsNotasMargen) {
  const notas: NotaMargen[] = []

  if (partitura) {
    const totalCompases = partitura.measures.length
    const totalNotas = partitura.measures.reduce((suma, compas) => suma + compas.events.length, 0)
    const eventos = partitura.measures.flatMap((compas) => compas.events)
    const voces = new Set(eventos.map((evento) => `${evento.hand}:${evento.voice}`)).size
    const manos = new Set(eventos.map((evento) => evento.hand)).size
    const simbolos = Array.from(
      new Set(partitura.measures.flatMap((compas) => compas.chords?.map((acorde) => acorde.symbol) ?? [])),
    )
    const primeraMedida = partitura.measures[0]
    const compasTexto = primeraMedida
      ? `${primeraMedida.timeSignature[0]}/${primeraMedida.timeSignature[1]}`
      : '—'
    const armaduraTexto = primeraMedida?.keySignature ?? '—'
    const incidencias = validacion?.incidencias ?? []
    const esValida = validacion?.esValido ?? true

    notas.push({
      titulo: 'Métrica',
      texto: esValida
        ? `Los ${totalCompases} compases respetan su indicación, sin desbordes ni solapamientos.`
        : `${incidencias.length} incidencia${incidencias.length === 1 ? '' : 's'} detectada${incidencias.length === 1 ? '' : 's'} en la métrica de la partitura.`,
      cambio: !esValida,
    })

    notas.push({
      titulo: 'Estructura',
      texto: `${totalNotas} notas en ${voces} ${voces === 1 ? 'voz' : 'voces'} y ${manos} ${manos === 1 ? 'mano' : 'manos'}; compás ${compasTexto}, armadura ${armaduraTexto}.`,
    })

    notas.push({
      titulo: 'Cifrado',
      texto:
        simbolos.length > 0
          ? simbolos.join(' · ')
          : 'Sin acordes anotados en el MusicXML de origen.',
    })

    for (const incidencia of incidencias.slice(0, MAXIMO_INCIDENCIAS_MARGEN)) {
      notas.push({
        titulo: `Compás ${incidencia.compas}`,
        texto: incidencia.mensaje,
        cambio: true,
      })
    }

    if (incidencias.length > MAXIMO_INCIDENCIAS_MARGEN) {
      notas.push({
        titulo: '…',
        texto: `Hay ${incidencias.length - MAXIMO_INCIDENCIAS_MARGEN} incidencias más en la validación.`,
        cambio: true,
      })
    }
  } else {
    notas.push({
      titulo: 'MusicXML',
      texto: 'Abre una partitura para ver aquí su validación métrica y su ficha.',
    })
  }

  return (
    <aside
      className="margen"
      aria-label={children ? 'Cifrado y notas al margen' : 'Notas al margen'}
    >
      {children}
      <div className="margen-contenido">
        <h2>Notas al margen</h2>
        {notas.map((nota, indice) => (
          <div
            key={`${nota.titulo}-${indice}`}
            className={`nota${nota.cambio ? ' cambio' : ''}`}
          >
            <b>{indice + 1}</b>
            <span>
              <strong>{nota.titulo}.</strong> {nota.texto}
            </span>
          </div>
        ))}
        <DiagnosticoMargen
          diagnosticoOriginal={diagnosticoOriginal}
          diagnosticoSimplificado={diagnosticoSimplificado}
          validacion={validacion}
        />
        <div className="leyenda">
          El MusicXML re-serializado conserva compases, voces, armaduras, acordes y ligaduras.
        </div>
      </div>
    </aside>
  )
}
