import { EstadoSubEvento } from "@eventos/shared";
import { apiRequest } from "../../../lib/apiClient";
import type { CatalogEventApi } from "../types/eventCatalog.types";

interface CatalogEventSummary extends Partial<CatalogEventApi> {
  idEvento: number;
}

export interface CatalogEventsResult {
  events: CatalogEventApi[];
  failedCount: number;
}

function nowInMexico() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const part = (name: string) =>
    parts.find((item) => item.type === name)?.value ?? "00";

  return {
    date: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}:${part("second")}`,
  };
}

function normalizarEventoCatalogo(
  event: CatalogEventApi,
  expectedId: number,
  now: { date: string; time: string },
): CatalogEventApi | null {
  if (
    !event ||
    typeof event !== "object" ||
    event.idEvento !== expectedId ||
    typeof event.nombre !== "string" ||
    (event.poster != null && typeof event.poster !== "string") ||
    !Array.isArray(event.subEventos)
  ) {
    throw new Error("Detalle de evento inválido.");
  }

  const subEventos = event.subEventos.filter((activity) => {
    if (
      !activity ||
      typeof activity.nombre !== "string" ||
      typeof activity.estado !== "string" ||
      (activity.fecha != null &&
        (
          typeof activity.fecha.fecha !== "string" ||
          typeof activity.fecha.horaInicio !== "string" ||
          typeof activity.fecha.horaFin !== "string"
        )) ||
      (activity.recinto != null &&
        typeof activity.recinto.nombre !== "string")
    ) {
      throw new Error("Actividad inválida.");
    }

    const date = activity.fecha?.fecha?.slice(0, 10);
    const endTime = activity.fecha?.horaFin?.slice(0, 8);

    if (
      activity.estado !== EstadoSubEvento.ACEPTADO ||
      !date ||
      !endTime
    ) {
      return false;
    }

    return (
      date > now.date ||
      (date === now.date && endTime > now.time)
    );
  });

  return subEventos.length > 0
    ? { ...event, subEventos }
    : null;
}

export const eventCatalogService = {
  async getEvents(signal?: AbortSignal): Promise<CatalogEventsResult> {
    const summaries = await apiRequest<CatalogEventSummary[]>(
      "eventos",
      { signal },
    );

    if (!Array.isArray(summaries)) {
      throw new Error("La respuesta de eventos no es válida.");
    }

    if (summaries.length === 0) {
      return { events: [], failedCount: 0 };
    }

    const now = nowInMexico();

    const results = await Promise.allSettled(
      summaries.map(async (summary) => {
        if (
          !summary ||
          !Number.isInteger(summary.idEvento) ||
          summary.idEvento <= 0
        ) {
          throw new Error("Identificador de evento inválido.");
        }

        const event =
          Array.isArray(summary.subEventos) && typeof summary.nombre === "string"
            ? (summary as CatalogEventApi)
            : await apiRequest<CatalogEventApi>(
                `eventos/${summary.idEvento}`,
                { signal },
              );

        return normalizarEventoCatalogo(event, summary.idEvento, now);
      }),
    );

    if (signal?.aborted) {
      throw new DOMException("Solicitud cancelada", "AbortError");
    }

    if (results.every((result) => result.status === "rejected")) {
      throw new Error("No se pudieron cargar los detalles de los eventos.");
    }

    const failedCount = results.filter(
      (result) => result.status === "rejected",
    ).length;

    const events = results.flatMap((result) =>
      result.status === "fulfilled" && result.value !== null
        ? [result.value]
        : [],
    );

    return { events, failedCount };
  },
};