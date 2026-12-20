import { ColoringModes } from 'opensheetmusicdisplay'

/**
 * Colores por nota musical (pitch class diatónica), independientes de la octava
 * y de la enarmonía: OSMD asigna cada nota por su paso natural (C..B).
 * Los tonos se eligieron legibles sobre el fondo papel (#FBF8F0), con contraste
 * suficiente para distinguir las cabezas de nota.
 */
export const COLOR_DO = '#8B5A2B'
export const COLOR_RE = '#dd4d3d'
export const COLOR_MI = '#D35400'
export const COLOR_FA = '#f7c82d'
export const COLOR_SOL = '#2E7D32'
export const COLOR_LA = '#1F5FA8'
export const COLOR_SI = '#6C3483'
export const COLOR_SILENCIO = '#171717'

/**
 * Conjunto de colores esperado por `coloringSetCustom` de OSMD: 8 valores en
 * orden Do, Re, Mi, Fa, Sol, La, Si y, en último lugar, el silencio.
 */
export const CONJUNTO_COLORES_NOTAS: readonly string[] = [
  COLOR_DO,
  COLOR_RE,
  COLOR_MI,
  COLOR_FA,
  COLOR_SOL,
  COLOR_LA,
  COLOR_SI,
  COLOR_SILENCIO,
]

/** Leyenda de la interfaz: letra inglesa (A–G) y color con el que se pinta esa nota. */
export const LEYENDA_COLORES_NOTAS: readonly { letra: string; color: string }[] = [
  { letra: 'A', color: COLOR_LA },
  { letra: 'B', color: COLOR_SI },
  { letra: 'C', color: COLOR_DO },
  { letra: 'D', color: COLOR_RE },
  { letra: 'E', color: COLOR_MI },
  { letra: 'F', color: COLOR_FA },
  { letra: 'G', color: COLOR_SOL },
]

/** Opciones de OSMD para activar el coloreado por nombre de nota. */
export const OPCIONES_COLOREADO_NOTAS = {
  coloringMode: ColoringModes.CustomColorSet,
  coloringSetCustom: [...CONJUNTO_COLORES_NOTAS],
  coloringEnabled: true,
}

/** Opciones de OSMD para desactivar el coloreado y volver a la tinta por defecto. */
export const OPCIONES_SIN_COLOREADO = {
  coloringMode: ColoringModes.XML,
  coloringEnabled: false,
}
