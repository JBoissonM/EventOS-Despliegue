import { CalendarDays, Clock3, MapPin, UsersRound } from "lucide-react";
import {
  ModalidadAcceso,
  esModalidadConQr,
  esModalidadConRegistro,
  obtenerEtiquetaModalidad,
  ETIQUETAS_MODALIDAD,
} from "@eventos/shared";
import { Link } from "react-router";
import { ModalidadAccesoHelp } from "../../../../components/molecules/ModalidadAccesoHelp";
import { useReservationAvailability } from "../../../reservations/hooks/useReservationAvailability";
import type { EventActivityViewModel } from "../../types/eventDetails.types";
import { getAuthPathWithReturnUrl } from "../../utils/eventReturnUrl";
import { formatEventDate } from "../../utils/formatEventDate";
import { Badge } from "../../../../components/atoms/Badge/Badge";
import { InfoTooltip } from "../../../../components/atoms/InfoTooltip/InfoTooltip";
import {
  TOOLTIP_AFORO_ASISTENTE,
  TOOLTIP_RECINTO_ASISTENTE,
} from "../../../../components/molecules/EventoTooltipsContent";

interface ActivityInformationCardProps {
  activity: EventActivityViewModel;
  returnPath: string;
}

export function ActivityInformationCard({
  activity,
  returnPath,
}: ActivityInformationCardProps) {
  const { availability, isLoading, error, errorKind, refresh } =
    useReservationAvailability(activity.idSubEvento);
  const venueDisabled = errorKind === "recinto-inhabilitado";
  const requiresReservation =
    esModalidadConRegistro(activity.idModalidadAcceso) &&
    activity.idModalidadAcceso !== ModalidadAcceso.ACCESO_LIBRE;
  const cupos =
    availability?.idSubEvento === activity.idSubEvento
      ? availability.lugaresDisponibles
      : null;
  const hasSession = Boolean(localStorage.getItem("token"));
  const currentAvailability =
    availability?.idSubEvento === activity.idSubEvento ? availability : null;
  const backendAllowsReservation =
    currentAvailability !== null &&
    "permiteReservar" in currentAvailability &&
    currentAvailability.permiteReservar === true;
  const backendDeniesReservation =
    currentAvailability !== null &&
    "permiteReservar" in currentAvailability &&
    currentAvailability.permiteReservar === false;
  const canReserve =
    !isLoading &&
    !error &&
    backendAllowsReservation &&
    currentAvailability !== null &&
    currentAvailability.lugaresDisponibles > 0;
  const noAvailability =
    !isLoading &&
    (venueDisabled ||
      (!error &&
        currentAvailability !== null &&
        (backendDeniesReservation ||
          currentAvailability.lugaresDisponibles <= 0)));
  const loginPath = getAuthPathWithReturnUrl("/login", returnPath);

  const data = [
    {
      label: "Fecha",
      value: formatEventDate(activity.fecha?.fecha),
      Icon: CalendarDays,
    },
    {
      label: "Espacio",
      value: activity.recinto?.nombre ?? "Por confirmar",
      Icon: MapPin,
    },
    {
      label: "Horario",
      value: activity.fecha
        ? `${activity.fecha.horaInicio.slice(0, 5)}–${activity.fecha.horaFin.slice(0, 5)} hrs`
        : "Por confirmar",
      Icon: Clock3,
    },
    {
      label: "Cupos restantes",
      value:
        !isLoading && !error && cupos !== null
          ? `${cupos}/${currentAvailability?.cupoEfectivo ?? activity.cupoEfectivo ?? activity.recinto?.aforo ?? "?"}`
          : "Por confirmar",
      Icon: UsersRound,
    },
  ];

  return (
    <section
      aria-label="Información de la actividad"
      className="flex min-h-80 w-full space-y-5 flex-col rounded-md border border-eventos-panel-border bg-eventos-panel-surface p-5 sm:p-7"
    >
      <div id="contenedorAcceso" className="inline-flex gap-2">
        {/*     <Badge variant="secondary" className="py-1">
          {obtenerEtiquetaModalidad(activity.idModalidadAcceso)}
        </Badge> */}
        <details
          id="contenedorBoxTutorial"
          className="rounded-lg bg-white px-4 py-2.5 text-sm border border-gray-200 shadow-sm"
        >
          <summary className="cursor-pointer font-semibold text-eventos-primary select-none">
            {ETIQUETAS_MODALIDAD[activity.idModalidadAcceso]}
          </summary>
          <div className="mt-3">
            <ModalidadAccesoHelp
              idModalidadAcceso={activity.idModalidadAcceso}
              embedded
              hideTitle
            />
          </div>
        </details>

        {/*    <p className="mb-3 self-start rounded-full bg-eventos-secondary-light px-3 py-1 text-sm font-semibold text-eventos-secondary">
        {obtenerEtiquetaModalidad(activity.idModalidadAcceso)}
      </p> */}
      </div>
      <dl className="space-y-5 text-eventos-body-text">
        {data.map(({ label, value, Icon }) => (
          <div key={label} className="relative min-w-0 pl-9 text-pretty">
            <Icon
              size={22}
              className="absolute left-0 top-0 text-eventos-secondary"
              aria-hidden="true"
            />
            <dt className="inline font-semibold">
              {label}:
              {label === "Espacio" && (
                <InfoTooltip
                  content={TOOLTIP_RECINTO_ASISTENTE}
                  ariaLabel="Qué es el espacio o recinto"
                  className="mx-1 align-middle"
                />
              )}
              {label === "Cupos restantes" && (
                <InfoTooltip
                  content={TOOLTIP_AFORO_ASISTENTE}
                  ariaLabel="Qué significan los cupos y el aforo"
                  className="mx-1 align-middle"
                />
              )}
            </dt>{" "}
            <dd className="inline break-words">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-8 space-y-3 text-center" aria-live="polite">
        {isLoading && (
          <p className="text-sm text-eventos-muted-text">
            Consultando disponibilidad...
          </p>
        )}
        {/* Solo para acceso libre: no tiene cuadro de reservación donde mostrar el motivo */}
        {error && !isLoading && venueDisabled && !requiresReservation && (
          <p
            role="status"
            className="text-sm font-semibold text-eventos-error-strong"
          >
            {error}
          </p>
        )}
        {error && !isLoading && !venueDisabled && (
          <div className="space-y-2">
            <p className="text-sm text-eventos-error-strong">
              No se pudo consultar la disponibilidad.
            </p>
            <p className="text-sm text-eventos-body-text">{error}</p>
            <button
              type="button"
              onClick={refresh}
              className="rounded-md border border-eventos-primary px-4 py-2 font-semibold text-eventos-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary"
            >
              Reintentar
            </button>
          </div>
        )}
        {!requiresReservation ? (
          <p className="rounded-md bg-eventos-secondary-light p-4 text-sm text-eventos-secondary">
            Acceso libre hasta completar el aforo del recinto.
          </p>
        ) : (
          <div className="rounded-md border border-eventos-panel-border bg-eventos-surface p-4">
            <p className="font-semibold text-eventos-ink">
              Requiere reservación previa
            </p>
            <p className="mt-2 text-sm text-eventos-body-text">
              {activity.idModalidadAcceso === ModalidadAcceso.QR_MAPA
                ? "Para ingresar necesitas reservar un asiento y presentar un boleto con código QR válido."
                : esModalidadConQr(activity.idModalidadAcceso)
                  ? "Para ingresar necesitas una reservación y un boleto con código QR válido."
                  : "Para ingresar necesitas registrar tu lugar. Esta modalidad no utiliza código QR."}
            </p>
            {noAvailability && (
              <p
                role="status"
                className="mt-3 text-sm font-semibold text-eventos-error-strong"
              >
                {venueDisabled
                  ? "No es posible realizar reservaciones para esta actividad en este momento porque el recinto asignado no está habilitado."
                  : "No es posible realizar reservaciones para esta actividad en este momento."}
              </p>
            )}
            {canReserve && !hasSession && (
              <Link
                to={loginPath}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-md bg-eventos-primary px-5 py-2 text-center text-sm font-semibold text-eventos-on-primary hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary"
              >
                Iniciar sesión para reservar
              </Link>
            )}
            {canReserve && hasSession && (
              <Link
                to={`/eventos/${activity.idEvento}/actividades/${activity.idSubEvento}/reservar`}
                state={{ returnPath }}
                className="mt-4 inline-flex min-h-11 items-center justify-center rounded-md bg-eventos-primary px-5 py-2 text-center text-sm font-semibold text-eventos-on-primary hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary"
              >
                Reservar lugar
              </Link>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
