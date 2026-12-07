import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "../../../lib/apiClient";
import type { ReservationAvailability } from "../services/reservations.service";
import { reservationsService } from "../services/reservations.service";

/**
 * Tipo de error al consultar disponibilidad, para que cada pantalla decida qué mostrar:
 * - "recinto-inhabilitado": el backend respondió con codigo RECINTO_INHABILITADO (no sirve reintentar).
 * - "servidor": error 5xx (base de datos o backend).
 * - "conexion": no hubo respuesta del servidor (backend caído, sin internet, CORS).
 * - "otro": cualquier otro error con su mensaje (evento privado, no encontrado, etc.).
 */
export type AvailabilityErrorKind =
  | "recinto-inhabilitado"
  | "servidor"
  | "conexion"
  | "otro";

const CODIGO_RECINTO_INHABILITADO = "RECINTO_INHABILITADO";

function describeAvailabilityError(cause: unknown): {
  kind: AvailabilityErrorKind;
  message: string;
} {
  if (cause instanceof ApiError) {
    if (cause.codigo === CODIGO_RECINTO_INHABILITADO) {
      return {
        kind: "recinto-inhabilitado",
        message: "El recinto asignado a esta actividad no está habilitado por el momento.",
      };
    }

    if (cause.status >= 500) {
      return {
        kind: "servidor",
        message:
          "Ocurrió un problema en el servidor al consultar la disponibilidad. Intenta de nuevo en unos minutos.",
      };
    }

    if (cause.status === 429) {
      return {
        kind: "otro",
        message:
          "Se hicieron demasiadas consultas en poco tiempo. Espera un momento e intenta de nuevo.",
      };
    }

    return {
      kind: "otro",
      message: cause.message || "No se pudo consultar la disponibilidad.",
    };
  }

  // fetch solo lanza errores que no son ApiError cuando no hubo respuesta del servidor
  return {
    kind: "conexion",
    message:
      "No se pudo conectar con el servidor. Revisa tu conexión a internet e intenta de nuevo.",
  };
}

export function useReservationAvailability(
  idSubEvento: number | null,
  autoRefreshMs = 0,
) {
  const [availability, setAvailability] =
    useState<ReservationAvailability | null>(null);

  const availabilityRef = useRef<ReservationAvailability | null>(null);
  // Subevento al que pertenece el error mostrado; se conserva mientras se vuelve a consultar
  const errorSubEventoRef = useRef<number | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorKind, setErrorKind] = useState<AvailabilityErrorKind | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const refresh = useCallback(() => {
    setRefreshKey((current) => current + 1);
  }, []);

  useEffect(() => {
    if (idSubEvento === null) {
      availabilityRef.current = null;
      errorSubEventoRef.current = null;
      setAvailability(null);
      setError("El identificador del subevento no es válido.");
      setErrorKind("otro");
      setIsLoading(false);
      setIsRefreshing(false);
      return;
    }

    const controller = new AbortController();

    const hasCurrentAvailability =
      availabilityRef.current?.idSubEvento === idSubEvento;

    if (hasCurrentAvailability) {
      setIsLoading(false);
      setIsRefreshing(true);
    } else {
      availabilityRef.current = null;
      setAvailability(null);
      setIsLoading(true);
      setIsRefreshing(false);
    }

    // El error de este mismo subevento se mantiene hasta tener una respuesta nueva,
    // así la pantalla de error no parpadea en cada actualización automática.
    if (errorSubEventoRef.current !== idSubEvento) {
      errorSubEventoRef.current = null;
      setError(null);
      setErrorKind(null);
    }

    void reservationsService
      .getAvailability(idSubEvento, controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;

        availabilityRef.current = data;
        errorSubEventoRef.current = null;
        setAvailability(data);
        setError(null);
        setErrorKind(null);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;

        const { kind, message } = describeAvailabilityError(cause);

        if (kind === "recinto-inhabilitado") {
          // No seguir mostrando datos viejos (por ejemplo, el mapa de asientos)
          availabilityRef.current = null;
          setAvailability(null);
        }

        errorSubEventoRef.current = idSubEvento;
        setError(message);
        setErrorKind(kind);
      })
      .finally(() => {
        if (controller.signal.aborted) return;

        setIsLoading(false);
        setIsRefreshing(false);
      });

    return () => {
      controller.abort();
    };
  }, [idSubEvento, refreshKey]);

  useEffect(() => {
    if (idSubEvento === null || autoRefreshMs <= 0) return;

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    }, autoRefreshMs);

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange,
      );
    };
  }, [idSubEvento, autoRefreshMs, refresh]);

  return {
    availability:
      availability?.idSubEvento === idSubEvento ? availability : null,
    isLoading,
    isRefreshing,
    error,
    errorKind,
    refresh,
  };
}