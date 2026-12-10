import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { HomeHero, HomeSkeleton, HomeDock, updateHomeSpotlight } from "./HomeExperience";
import { CatalogEventCard } from "../event-catalog/components/CatalogEventCard";
import { useEventCatalog } from "../event-catalog/hooks/useEventCatalog";
import { TicketCard } from "../tickets/components/molecules/TicketCard";
import { EstadoSubEvento } from "@eventos/shared";
import { useMyTickets } from "../tickets/hooks/useMyTickets";
import { ticketsService } from "../tickets/services/tickets.service";
import { mapTicketToCard } from "../tickets/utils/mapTicketToCard";
import { ConfirmationDialog } from "../../components/organisms/ConfirmationDialog/ConfirmationDialog";
import { ApiError, apiRequest } from "../../lib/apiClient";
import { PageContainer } from "../../components/templates/PageContainer";
import { InfoTooltip } from "../../components/atoms/InfoTooltip/InfoTooltip";
import { ArrowRight, X } from "lucide-react";
import { PageForwardLink } from "../../components/molecules/PageForwardLink";

import { useCancellationClock } from "../tickets/hooks/useCancellationClock";
import { puedeCancelarAsistencia } from "../tickets/utils/puedeCancelarAsistencia";

export { puedeCancelarAsistencia } from "../tickets/utils/puedeCancelarAsistencia";

export function MenuAsistente() {
  const navigate = useNavigate();
  const { events, status, error, retry, failedCount } = useEventCatalog();
  const agenda = useMyTickets();

  const [selectedTicket, setSelectedTicket] = useState<
    ReturnType<typeof mapTicketToCard> | null
  >(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [clockNow, setClockNow] = useCancellationClock();
  const [estadoCuenta, setEstadoCuenta] = useState<
    "cargando" | "verificado" | "pendiente" | "oculto"
  >(() =>
    sessionStorage.getItem("eventos:asistente-franja-oculta") === "1"
      ? "oculto"
      : "cargando",
  );

  useEffect(() => {
    if (estadoCuenta === "oculto") return;

    const controller = new AbortController();
    const token = localStorage.getItem("token");
    if (!token) {
      setEstadoCuenta("oculto");
      return;
    }

    try {
      const usuario = JSON.parse(localStorage.getItem("usuario") ?? "{}") as {
        tipoCuenta?: string;
        esJefeAcademia?: boolean;
      };
      const tipo = String(usuario.tipoCuenta ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      if (
        tipo.includes("subdireccion") ||
        tipo.includes("administrador") ||
        tipo.includes("admin") ||
        Boolean(usuario.esJefeAcademia)
      ) {
        setEstadoCuenta("verificado");
        return;
      }
    } catch {
      // Continuar con consulta al servidor
    }

    void apiRequest<{ cuenta?: string | number; verificacionVigente?: boolean }>(
      "usuarios/perfil",
      { signal: controller.signal },
    )
      .then((perfil) => {
        if (controller.signal.aborted) return;
        const verificado =
          perfil.cuenta === "Verificado" ||
          Number(perfil.cuenta) === 2 ||
          perfil.verificacionVigente === true;
        setEstadoCuenta(verificado ? "verificado" : "pendiente");
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setEstadoCuenta("oculto");
        }
      });

    return () => controller.abort();
  }, [estadoCuenta]);

  const ocultarFranja = () => {
    sessionStorage.setItem("eventos:asistente-franja-oculta", "1");
    setEstadoCuenta("oculto");
  };

  const eventosProximos = useMemo(() => {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(clockNow));

    const obtenerParte = (tipo: string) =>
      partes.find((parte) => parte.type === tipo)?.value ?? "00";

    const fechaActual = `${obtenerParte("year")}-${obtenerParte("month")}-${obtenerParte("day")}`;
    const horaActual = `${obtenerParte("hour")}:${obtenerParte("minute")}`;

    return events
      .flatMap((evento) => {
        const actividadesVigentes = (evento.subEventos ?? [])
          .filter((actividad) => {
            if (actividad.estado === EstadoSubEvento.CANCELADO) {
              return false;
            }

            const fecha = actividad.fecha?.fecha?.slice(0, 10);
            const horaFin = actividad.fecha?.horaFin?.slice(0, 5);

            if (!fecha || !horaFin) {
              return false;
            }

            return (
              fecha > fechaActual ||
              (fecha === fechaActual && horaFin > horaActual)
            );
          })
          .map((actividad) => ({
            actividad,
            orden: `${actividad.fecha?.fecha?.slice(0, 10) ?? ""}T${actividad.fecha?.horaInicio?.slice(0, 5) ?? ""}`,
          }))
          .sort((primera, segunda) =>
            primera.orden.localeCompare(segunda.orden),
          );

        if (actividadesVigentes.length === 0) {
          return [];
        }

        return [
          {
            evento: {
              ...evento,
              subEventos: actividadesVigentes.map(
                ({ actividad }) => actividad,
              ),
            },
            siguienteActividad: actividadesVigentes[0].orden,
          },
        ];
      })
      .sort(
        (primero, segundo) =>
          primero.siguienteActividad.localeCompare(
            segundo.siguienteActividad,
          ) || primero.evento.idEvento - segundo.evento.idEvento,
      )
      .slice(0, 3)
      .map(({ evento }) => evento);
  }, [events, clockNow]);

  const agendaItems = useMemo(() => {
    const partes = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Mexico_City",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(clockNow));

    const obtenerParte = (tipo: string) =>
      partes.find((parte) => parte.type === tipo)?.value ?? "00";

    const fechaActual = `${obtenerParte("year")}-${obtenerParte("month")}-${obtenerParte("day")}`;
    const horaActual = `${obtenerParte("hour")}:${obtenerParte("minute")}`;

    return agenda.tickets
      .map(mapTicketToCard)
      .filter((ticket) => {
        if (ticket.status !== "active" || !ticket.dateIso) {
          return false;
        }

        return (
          ticket.dateIso > fechaActual ||
          (ticket.dateIso === fechaActual && ticket.endTime > horaActual)
        );
      })
      .sort(
        (primero, segundo) =>
          primero.dateIso!.localeCompare(segundo.dateIso!) ||
          primero.startTime.localeCompare(segundo.startTime),
      )
      .slice(0, 3);
  }, [agenda.tickets, clockNow]);

  useEffect(() => {
    if (!selectedTicket || isCancelling) {
      return;
    }

    if (!puedeCancelarAsistencia(selectedTicket, Date.now())) {
      setSelectedTicket(null);
      setSuccessMessage(null);
      setCancelError(
        "El plazo de cancelación de esta actividad ha finalizado.",
      );
    }
  }, [selectedTicket, isCancelling, clockNow]);

  const confirmCancel = async () => {
    if (!selectedTicket || isCancelling) return;

    if (!puedeCancelarAsistencia(selectedTicket, Date.now())) {
      setSelectedTicket(null);
      setCancelError(
        "La actividad ya comenzó. Ya no es posible cancelar la asistencia.",
      );
      setClockNow(Date.now());
      return;
    }

    setIsCancelling(true);
    setCancelError(null);
    setSuccessMessage(null);

    try {
      await ticketsService.cancelTicket(Number(selectedTicket.id));
      setSelectedTicket(null);
      setSuccessMessage("Tu asistencia se canceló correctamente.");
      agenda.refresh();
    } catch (cause: unknown) {
      setCancelError(
        cause instanceof ApiError
          ? cause.message
          : "No fue posible cancelar tu asistencia. Intenta nuevamente.",
      );

      setSelectedTicket(null);

      if (cause instanceof ApiError && cause.status === 409) {
        setClockNow(Date.now());
        agenda.refresh();
        retry();
      }
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <PageContainer>
      <div className="eventos-home-premium space-y-10 text-eventos-body-text" onPointerMove={updateHomeSpotlight}>
        <HomeHero next={agendaItems[0]} agendaStatus={agenda.status} />
        {estadoCuenta === "pendiente" && (
          <div
            role="region"
            aria-label="Aviso para proponer eventos"
            className="flex flex-col gap-3 rounded-xl border border-alerta-margen bg-alerta-verificacion px-4 py-3.5 text-eventos-ink shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold sm:text-base">
                ¿Quieres proponer un evento? Verifica tu identidad una vez.
              </p>
              <p className="text-sm text-eventos-body-text">
                Para solicitar fechas y recintos en ESCOM primero acredita tu cuenta.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                to="/verificacion"
                className="inline-flex min-h-11 items-center justify-center rounded-md bg-eventos-primary px-4 py-2 text-sm font-semibold text-eventos-on-primary transition-colors hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10"
              >
                Verificar identidad
              </Link>
              <button
                type="button"
                aria-label="Ocultar aviso"
                onClick={ocultarFranja}
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-eventos-ink transition-colors hover:bg-black/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:h-10 sm:w-10"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {estadoCuenta === "verificado" && (
          <div
            role="region"
            aria-label="Accesos rápidos de organizador"
            className="flex flex-col gap-3 rounded-xl border border-eventos-panel-border bg-eventos-surface px-4 py-3.5 text-eventos-ink shadow-sm sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-semibold sm:text-base">
                Tu cuenta verificada puede proponer actividades en ESCOM.
              </p>
              <p className="text-sm text-eventos-muted-text">
                Gestiona tus solicitudes en Mis eventos o consulta tus reservas en Mis boletos.
              </p>
            </div>
            <div className="flex flex-wrap shrink-0 items-center gap-2">
              <Link
                to="/solicitud-evento"
                className="inline-flex min-h-11 items-center justify-center rounded-md bg-eventos-primary px-4 py-2 text-sm font-semibold text-eventos-on-primary transition-colors hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10"
              >
                Solicitar evento
              </Link>
              <Link
                to="/organizador/mis-eventos"
                className="inline-flex min-h-11 items-center justify-center rounded-md border border-eventos-panel-border px-3.5 py-2 text-sm font-semibold text-eventos-ink transition-colors hover:bg-eventos-panel-surface focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10"
              >
                Mis eventos
              </Link>
              <button
                type="button"
                aria-label="Ocultar aviso"
                onClick={ocultarFranja}
                className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-md text-eventos-muted-text transition-colors hover:bg-eventos-panel-surface hover:text-eventos-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:h-10 sm:w-10"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        <section className="eh-section">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <h2 className="flex items-center gap-2 text-eventos-heading font-bold text-eventos-ink">
              Eventos Próximos
              <InfoTooltip
                ariaLabel="Información sobre eventos próximos"
                content="Se muestran hasta tres eventos disponibles en la cartelera, ordenados por la fecha y hora de su próxima actividad."
              />
            </h2>
            <PageForwardLink to={"/asistente/cartelera"} label={"Ver cartelera completa"}/>
          </div>

          {status === "loading" && (
            <HomeSkeleton label="Cargando eventos próximos..." />
          )}

          {status === "error" && (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-lg border border-eventos-panel-border p-8 text-center"
            >
              <p>{error}</p>

              <button
                type="button"
                onClick={retry}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-eventos-primary px-4 py-2 text-base font-semibold text-eventos-on-primary hover:bg-eventos-action-hover sm:min-h-10 sm:text-sm"
              >
                Reintentar
              </button>
            </div>
          )}


          {status === "success" && failedCount > 0 && (
            <div
              role="alert"
              className="mb-6 flex flex-col gap-3 rounded-lg border border-eventos-panel-border bg-eventos-surface p-5"
            >
              <div>
                <p className="font-semibold text-eventos-ink">
                  No se pudieron cargar todos los eventos
                </p>
                <p className="mt-2 text-sm text-eventos-muted-text">
                  {failedCount === 1
                    ? "No se pudo recuperar la información de un evento."
                    : `No se pudo recuperar la información de ${failedCount} eventos.`}{" "}
                  Puedes consultar los eventos disponibles o intentar cargar nuevamente.
                </p>
              </div>

              <div>
                <button
                  type="button"
                  onClick={retry}
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-eventos-primary px-4 py-2 text-base font-semibold text-eventos-on-primary hover:bg-eventos-action-hover sm:min-h-10 sm:text-sm"
                >
                  Reintentar carga
                </button>
              </div>
            </div>
          )}

          {status === "success" && eventosProximos.length > 0 && (
            <div className="eh-grid grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {eventosProximos.map((evento) => (
                <CatalogEventCard
                  key={evento.idEvento}
                  event={evento}
                  headingLevel="h3"
                />
              ))}
            </div>
          )}

          {status === "success" &&
            eventosProximos.length === 0 &&
            failedCount === 0 && (
            <div className="rounded-xl border border-dashed border-eventos-panel-border bg-eventos-surface px-5 py-12 text-center">
              <p className="text-eventos-heading font-bold text-eventos-ink">
                Sin eventos próximos
              </p>

              <Link
                to="/asistente/cartelera"
                className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-eventos-primary hover:underline sm:min-h-9 sm:text-sm"
              >
                Ir a la cartelera
              </Link>
            </div>
          )}
        </section>

        <section id="eh-mi-agenda" className="eh-section space-y-5 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="flex items-center gap-2 text-eventos-heading font-bold text-eventos-ink">
              Mi Agenda
              <InfoTooltip
                ariaLabel="Información sobre mi agenda"
                content="Se muestran hasta tres boletos vigentes de tus actividades próximas o en curso, ordenados por fecha y hora."
              />
            </h2>
            <PageForwardLink to={"/asistente/boletos"} label={"Ver mis boletos"}/>
          </div>

          {cancelError && (
            <p
              role="alert"
              className="rounded-lg border border-eventos-error p-3 text-sm text-eventos-error"
            >
              {cancelError}
            </p>
          )}

          {successMessage && (
            <p
              role="status"
              className="rounded-lg border border-eventos-success p-3 text-sm text-eventos-success"
            >
              {successMessage}
            </p>
          )}

          {agenda.status === "loading" && (
            <HomeSkeleton label="Cargando tu agenda..." />
          )}

          {agenda.status === "error" && (
            <div
              role="alert"
              className="flex flex-col items-center gap-3 rounded-lg border border-eventos-panel-border p-8 text-center"
            >
              <p>{agenda.error}</p>

              <button
                type="button"
                onClick={agenda.refresh}
                className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-eventos-primary px-4 py-2 text-base font-semibold text-eventos-on-primary hover:bg-eventos-action-hover sm:min-h-10 sm:text-sm"
              >
                Reintentar
              </button>
            </div>
          )}

          {agenda.status === "success" && agendaItems.length > 0 && (
            <div className="eh-grid grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {agendaItems.map((ticket) => (
                <TicketCard
                  key={ticket.id}
                  {...ticket}
                  onViewQr={() =>
                    navigate(`/asistente/boletos/${ticket.id}`)
                  }
                  onCancel={
                    puedeCancelarAsistencia(ticket, clockNow)
                      ? () => {
                        if (!puedeCancelarAsistencia(ticket, Date.now())) {
                          setClockNow(Date.now());
                          setCancelError(
                            "La actividad ya comenzó. Ya no es posible cancelar la asistencia.",
                          );
                          return;
                        }

                        setCancelError(null);
                        setSuccessMessage(null);
                        setSelectedTicket(ticket);
                      }
                      : undefined
                  }
                />
              ))}
            </div>
          )}

          {agenda.status === "success" && agendaItems.length === 0 && (
            <div className="rounded-xl border border-dashed border-eventos-panel-border bg-eventos-surface px-5 py-12 text-center">
              <p className="text-eventos-heading font-bold text-eventos-ink">
                Sin eventos agendados
              </p>

              <p className="mt-2 text-sm sm:text-base text-eventos-muted-text">
                No tienes asistencias activas próximas.
              </p>

              <Link
                to="/asistente/cartelera"
                className="mt-3 inline-flex min-h-11 items-center text-base font-semibold text-eventos-primary hover:underline sm:min-h-9 sm:text-sm"
              >
                Explorar eventos
              </Link>
            </div>
          )}
        </section>

        <HomeDock />

        <ConfirmationDialog
          isOpen={Boolean(selectedTicket)}
          title="Cancelar asistencia"
          description={`¿Estás seguro de que deseas cancelar tu asistencia a ${selectedTicket?.subEventName ?? selectedTicket?.eventName ?? "esta actividad"}? Esta acción liberará tu lugar.`}
          confirmText="Confirmar cancelación"
          cancelText="Volver"
          variant="danger"
          isLoading={isCancelling}
          onConfirm={() => void confirmCancel()}
          onCancel={() => {
            if (!isCancelling) setSelectedTicket(null);
          }}
        />
      </div>
    </PageContainer>
  );
}

export default MenuAsistente;
