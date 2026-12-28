import { useCallback, useEffect, useRef, useState } from 'react'
import type { ScoreModel, VelocidadReproduccion } from '../modelo/tipos'
import { beatsAlInicioDeCompas } from './lineaDeTiempo'
import { MotorReproduccion } from './motorReproduccion'

/** Estado y acciones de reproducción expuestos a la interfaz. */
export interface EstadoReproductor {
  reproduciendo: boolean
  cargando: boolean
  error: string | null
  alternar: () => Promise<void>
  detener: () => void
  obtenerPosicionBeats: () => number
  moverACompas: (indiceCompas: number) => Promise<void>
}

/**
 * Hook React que conecta el `MotorReproduccion` con los controles de la UI.
 * Reinicia la reproducción cuando cambia la partitura, aplica cambios de
 * velocidad en caliente sin cambiar la afinación y actualiza el balance de
 * volumen entre manos.
 * @param partitura Partitura actual o `null`.
 * @param velocidad Factor de velocidad seleccionado.
 * @param balance Posición del balance de volumen entre manos.
 * @returns Estado y acciones de reproducción.
 */
export function useReproductor(
  partitura: ScoreModel | null,
  velocidad: VelocidadReproduccion,
  balance: number,
): EstadoReproductor {
  const [reproduciendo, setReproduciendo] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const motorRef = useRef<MotorReproduccion | null>(null)
  if (!motorRef.current) {
    motorRef.current = new MotorReproduccion(() => setReproduciendo(false))
  }
  const motor = motorRef.current

  useEffect(() => {
    motor.detener()
    setReproduciendo(false)
    setError(null)
  }, [partitura, motor])

  useEffect(() => {
    return () => {
      motor.dispose()
    }
  }, [motor])

  useEffect(() => {
    if (partitura && motor.estaReproduciendo()) {
      void motor.cambiarVelocidad(partitura, velocidad)
    }
  }, [velocidad, partitura, motor])

  useEffect(() => {
    motor.establecerBalance(balance)
  }, [balance, motor])

  /** Alterna entre reproducir y pausar, cargando el piano si aún no está listo. */
  const alternar = async (): Promise<void> => {
    if (!partitura) return
    if (motor.estaReproduciendo()) {
      motor.pausar(partitura)
      setReproduciendo(false)
      return
    }
    setError(null)
    setCargando(true)
    try {
      await motor.reproducir(partitura, velocidad)
      setReproduciendo(motor.estaReproduciendo())
    } catch (fallo) {
      const detalle = fallo instanceof Error ? fallo.message : 'error desconocido'
      setError(`No se pudo cargar el piano: ${detalle}`)
      setReproduciendo(false)
    } finally {
      setCargando(false)
    }
  }

  /** Detiene la reproducción y limpia el estado de error. */
  const detener = (): void => {
    motor.detener()
    setReproduciendo(false)
  }

  /** Devuelve la posición musical actual en negras para sincronizar el cursor. */
  const obtenerPosicionBeats = useCallback((): number => {
    if (!partitura || !motorRef.current) return 0
    return motorRef.current.obtenerPosicionBeats(partitura)
  }, [partitura])

  /**
   * Sitúa la reproducción al inicio de un compás sin cambiar play/pausa.
   * @param indiceCompas Índice del compás en la partitura (0 para el primero).
   */
  const moverACompas = useCallback(
    async (indiceCompas: number): Promise<void> => {
      if (!partitura) return
      try {
        await motor.moverA(partitura, beatsAlInicioDeCompas(partitura, indiceCompas))
        setReproduciendo(motor.estaReproduciendo())
      } catch (fallo) {
        const detalle = fallo instanceof Error ? fallo.message : 'error desconocido'
        setError(`No se pudo reproducir: ${detalle}`)
        setReproduciendo(false)
      }
    },
    [partitura, motor],
  )

  return {
    reproduciendo,
    cargando,
    error,
    alternar,
    detener,
    obtenerPosicionBeats,
    moverACompas,
  }
}
