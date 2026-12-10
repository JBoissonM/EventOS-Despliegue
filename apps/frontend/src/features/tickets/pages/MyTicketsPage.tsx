import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { ConfirmationDialog } from "../../../components/organisms/ConfirmationDialog/ConfirmationDialog";
import { ApiError } from "../../../lib/apiClient";
import { TicketCard } from "../components/molecules/TicketCard";
import { PageContainer } from "../../../components/templates/PageContainer";
import type { TicketCardProps, TicketStatus } from "../components/molecules/TicketCard";
import { PageHeader } from "../../../components/organisms/PageHeader/PageHeader";
import { SearchField } from "../../../components/molecules/SearchField";
import { FilterDropdown } from "../../../components/molecules/FilterDropdown";
import { DateRangeFields } from "../../../components/molecules/DateRangeFields";
import { ClearFiltersButton } from "../../../components/molecules/ClearFiltersButton";
import { FeedbackNotice } from "../../../components/molecules/FeedbackNotice";
import { PageState } from "../../../components/organisms/PageState/PageState";
import { useCancellationClock } from "../hooks/useCancellationClock";
import { puedeCancelarAsistencia } from "../utils/puedeCancelarAsistencia";
import {
  calcularClaveOrdenProximo,
  compararClavesOrdenProximo,
  obtenerAhoraCdmx,
} from "../../../utils/fechaHorario";

export interface TicketItem extends Omit<TicketCardProps, "onViewQr" | "onViewDetails" | "onCancel"> {
  id: string;
  dateIso?: string;
}

export interface MyTicketsPageProps {
  tickets: TicketItem[];
  onCancelTicket: (ticketId: string) => Promise<void>;
  onViewQr: (ticketId: string) => void;
}

const normalize = (value: string) =>
  value.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const statuses: { value: TicketStatus; label: string }[] = [
  { value: "active", label: "Activo" },
  { value: "checked-in", label: "Ingresado" },
  { value: "cancelled", label: "Cancelado" },
];

const selectStyle = "min-h-11 w-full min-w-0 rounded-lg border border-eventos-panel-border bg-eventos-surface px-3 py-2 text-sm text-eventos-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary";

function canCancelTicket(ticket: TicketItem, now: number): boolean {
  return ticket.status === "active" && puedeCancelarAsistencia(ticket, now);
}

export function MyTicketsPage({ tickets, onCancelTicket, onViewQr }: MyTicketsPageProps) {
  const [clockNow, setClockNow] = useCancellationClock();
  const [search, setSearch] = useState("");
  const [period, setPeriod] = useState("");
  const [rangeStart, setRangeStart] = useState("");
  const [rangeEnd, setRangeEnd] = useState("");
  const [venue, setVenue] = useState("");
  const [status, setStatus] = useState("");
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const venueOptions = useMemo(
    () => Array.from(new Set(tickets.map((ticket) => ticket.venue).filter(Boolean))).sort((a, b) => a.localeCompare(b, "es")),
    [tickets],
  );

  const filteredTickets = useMemo(() => {
    const normalizedSearch = normalize(search.trim());
    const ahoraCdmx = obtenerAhoraCdmx();
    const today = ahoraCdmx.fechaHoy;
    const currentTime = ahoraCdmx.horaActual.slice(0, 5);
    const currentYear = Number(today.slice(0, 4));
    const currentMonthNum = Number(today.slice(5, 7));
    const currentMonth = today.slice(0, 7);
    const nextMonthDate = new Date(Date.UTC(currentYear, currentMonthNum, 1));
    const nextMonth = nextMonthDate.toISOString().slice(0, 7);
    const statusPriority: Record<TicketStatus, number> = {
      active: 0,
      "checked-in": 1,
      cancelled: 2,
    };

    return tickets
      .filter((ticket) => {
        const searchable = normalize([ticket.eventName, ticket.subEventName ?? ""].join(" "));
        const dateIso = ticket.dateIso ?? "";
        const matchesPeriod = period === ""
          || (period === "upcoming" && (dateIso > today || (dateIso === today && ticket.startTime >= currentTime)))
          || (period === "current-month" && dateIso.slice(0, 7) === currentMonth)
          || (period === "next-month" && dateIso.slice(0, 7) === nextMonth)
          || (period === "custom" && Boolean(dateIso) && (!rangeStart || dateIso >= rangeStart) && (!rangeEnd || dateIso <= rangeEnd));

        return (!normalizedSearch || searchable.includes(normalizedSearch))
          && matchesPeriod
          && (!venue || ticket.venue === venue)
          && (!status || ticket.status === status);
      })
      .sort((a, b) => {
        const cmp = compararClavesOrdenProximo(
          calcularClaveOrdenProximo(
            [{ fecha: a.dateIso, horaInicio: a.startTime, horaFin: a.endTime }],
            ahoraCdmx,
          ),
          calcularClaveOrdenProximo(
            [{ fecha: b.dateIso, horaInicio: b.startTime, horaFin: b.endTime }],
            ahoraCdmx,
          ),
        );
        if (cmp !== 0) {
          return cmp;
        }
        const prioCmp = statusPriority[a.status] - statusPriority[b.status];
        return prioCmp !== 0 ? prioCmp : Number(b.id) - Number(a.id);
      });
  }, [tickets, search, period, rangeStart, rangeEnd, venue, status]);

  const selectedTicket = tickets.find((ticket) => ticket.id === selectedTicketId);
  const hasFilters = Boolean(search || period || venue || status);

  useEffect(() => {
    if (selectedTicketId === null || isCancelling) return;

    if (!selectedTicket || !canCancelTicket(selectedTicket, Date.now())) {
      setSelectedTicketId(null);
      setSuccessMessage(null);
      setCancelError(
        selectedTicket?.status === "active"
          ? "El plazo de cancelación de esta actividad ha finalizado."
          : "Esta asistencia ya no puede cancelarse.",
      );
    }
  }, [selectedTicket, selectedTicketId, isCancelling, clockNow]);

  const clearFilters = () => {
    setSearch("");
    setPeriod("");
    setRangeStart("");
    setRangeEnd("");
    setVenue("");
    setStatus("");
  };

  const confirmCancel = async () => {
    if (!selectedTicket || isCancelling) return;

    if (!canCancelTicket(selectedTicket, Date.now())) {
      setSelectedTicketId(null);
      setSuccessMessage(null);
      setCancelError(
        selectedTicket.status === "active"
          ? "El plazo de cancelación de esta actividad ha finalizado."
          : "Esta asistencia ya no puede cancelarse.",
      );
      setClockNow(Date.now());
      return;
    }
    setIsCancelling(true);
    setCancelError(null);
    setSuccessMessage(null);
    try {
      await onCancelTicket(selectedTicket.id);
      setSelectedTicketId(null);
      setSuccessMessage("Tu asistencia se canceló correctamente.");
    } catch (cause: unknown) {
      setCancelError(cause instanceof ApiError ? cause.message : "No fue posible cancelar tu asistencia. Intenta nuevamente.");
      setSelectedTicketId(null);

      if (cause instanceof ApiError && cause.status === 409) {
        setClockNow(Date.now());
      }
    } finally {
      setIsCancelling(false);
    }
  };

  return (
    <PageContainer>
      <div className="eventos-tickets-motion space-y-7">
        <div className="flex flex-col gap-5 xl:flex-row xl:items-start xl:justify-between">
          <div className="shrink-0">
            <PageHeader
              title="Mis Boletos"
              description="Consulta tus reservas y administra tu asistencia."
              back={{
                to: "/menu-asistente",
                label: "Volver al menú principal",
              }}
            />
          </div>

          <div className="eventos-tickets-motion-filters w-full space-y-3 xl:max-w-5xl">
            <SearchField
              value={search}
              onChange={setSearch}
            />
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:gap-2">
              <div className="min-w-0">
                <FilterDropdown
                  label="Fecha"
                  allLabel="Todas las fechas"
                  value={period}
                  options={[
                    { value: "upcoming", label: "Próximas actividades" },
                    { value: "current-month", label: "Este mes" },
                    { value: "next-month", label: "Próximo mes" },
                    { value: "custom", label: "Rango personalizado" },
                  ]}
                  onChange={setPeriod}
                />
              </div>
              <div className="min-w-0">
                <FilterDropdown
                  label="Espacio"
                  allLabel="Todos los espacios"
                  value={venue}
                  options={venueOptions.map((name) => ({
                    value: name,
                    label: name,
                  }))}
                  onChange={setVenue}
                />
              </div>
              <div className="min-w-0">
                <FilterDropdown
                  label="Estado"
                  allLabel="Todos los estados"
                  value={status}
                  options={statuses}
                  onChange={setStatus}
                />
              </div>

              {period === "custom" && (
                <DateRangeFields
                  startDate={rangeStart}
                  endDate={rangeEnd}
                  onStartDateChange={setRangeStart}
                  onEndDateChange={setRangeEnd}
                  className="eventos-tickets-motion-reveal md:col-span-3"
                />
              )}
            </div>
          </div>
        </div>

        {hasFilters && (
          <div className="eventos-tickets-motion-reveal flex justify-end">
            <ClearFiltersButton onClick={clearFilters} />
          </div>
        )}

        {cancelError && (
          <FeedbackNotice
            variant="error"
            title="No se pudo cancelar la asistencia"
          >
            {cancelError}
          </FeedbackNotice>
        )}

        {successMessage && (
          <FeedbackNotice variant="success">
            {successMessage}
          </FeedbackNotice>
        )}

        {filteredTickets.length > 0 ? (
          <div className="eventos-tickets-motion-grid grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
            {filteredTickets.map((ticket) => {
              const canViewQr = ticket.supportsQr !== false;
              return (
                <TicketCard
                  key={ticket.id}
                  {...ticket}
                  onViewQr={ticket.status === "active" && canViewQr ? () => onViewQr(ticket.id) : undefined}
                  onViewDetails={ticket.status !== "active" && canViewQr ? () => onViewQr(ticket.id) : undefined}
                  onCancel={canCancelTicket(ticket, clockNow) ? () => {
                    if (!canCancelTicket(ticket, Date.now())) {
                      setClockNow(Date.now());
                      setSuccessMessage(null);
                      setCancelError("El plazo de cancelación de esta actividad ha finalizado.");
                      return;
                    }

                    setCancelError(null);
                    setSuccessMessage(null);
                    setSelectedTicketId(ticket.id);
                  } : undefined}
                />
              );
            })}
          </div>
        ) : (
          <PageState
            variant="empty"
            title={
              tickets.length === 0
                ? "No tienes boletos"
                : "No encontramos boletos con esos filtros"
            }
            description={
              tickets.length === 0
                ? "Explora la cartelera para reservar tu lugar."
                : "Modifica los filtros para consultar otros boletos."
            }
            action={
              tickets.length === 0 ? (
                <Link
                  to="/asistente/cartelera"
                  className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-md bg-eventos-primary px-5 py-2.5 text-base font-semibold text-eventos-on-primary hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary sm:min-h-10 sm:py-2 sm:text-sm"
                >
                  Ver cartelera
                </Link>
              ) : undefined
            }
          />
        )}

        <ConfirmationDialog
          isOpen={Boolean(selectedTicket)}
          title="Cancelar asistencia"
          description={`¿Estás seguro de que deseas cancelar tu asistencia a ${selectedTicket?.subEventName ?? selectedTicket?.eventName ?? "esta actividad"}? Esta acción liberará tu lugar.`}
          confirmText="Confirmar cancelación"
          cancelText="Volver"
          variant="danger"
          isLoading={isCancelling}
          onConfirm={() => void confirmCancel()}
          onCancel={() => { if (!isCancelling) setSelectedTicketId(null); }}
        />
      </div>
    </PageContainer>
  );
}

export default MyTicketsPage;
