import type { CSSProperties } from 'react'
import { factorVolumenMano } from '../audio/balanceManos'
import {
  BALANCE_MANOS_MAXIMO,
  BALANCE_MANOS_MINIMO,
  PASO_BALANCE_MANOS,
  PORCENTAJE_COMPLETO,
} from '../modelo/constantes'

interface PropsControlesBalance {
  balance: number
  onCambiarBalance: (balance: number) => void
}

/**
 * Deslizante de balance de volumen entre la mano izquierda (izquierda) y la derecha (derecha).
 * En el centro ambas manos suenan al volumen nominal; al arrastrar hacia un
 * lado se atenúa la mano contraria. Aplica en caliente durante la reproducción.
 * @param props Posición actual del balance y callback de cambio.
 * @returns Grupo de control del balance para la cabecera.
 */
export function ControlesBalance({ balance, onCambiarBalance }: PropsControlesBalance) {
  const volumenIzquierda = Math.round(
    factorVolumenMano('left', balance) * PORCENTAJE_COMPLETO,
  )
  const volumenDerecha = Math.round(factorVolumenMano('right', balance) * PORCENTAJE_COMPLETO)
  const descripcionVolumen = `Volumen mano izquierda ${volumenIzquierda}%, mano derecha ${volumenDerecha}%`
  // Desviación normalizada (-1 a 1) que el CSS usa para pintar el relleno simétrico
  // desde el centro del riel hacia el lado elegido, no como un medidor de volumen.
  const estiloBalance = {
    '--balance-valor': balance / BALANCE_MANOS_MAXIMO,
  } as CSSProperties

  return (
    <div className="balance-cabecera" role="group" aria-label="Balance de volumen entre manos">
      <span className="balance-etiqueta">Balance</span>
      <div className="balance-mando">
        <span className="balance-lado" aria-hidden="true">
          Izq
        </span>
        <input
          type="range"
          className="balance-deslizante"
          style={estiloBalance}
          min={BALANCE_MANOS_MINIMO}
          max={BALANCE_MANOS_MAXIMO}
          step={PASO_BALANCE_MANOS}
          value={balance}
          onChange={(evento) => onCambiarBalance(Number(evento.currentTarget.value))}
          aria-label="Balance de volumen entre mano izquierda y derecha"
          aria-valuetext={descripcionVolumen}
          title={descripcionVolumen}
        />
        <span className="balance-lado" aria-hidden="true">
          Der
        </span>
      </div>
    </div>
  )
}
