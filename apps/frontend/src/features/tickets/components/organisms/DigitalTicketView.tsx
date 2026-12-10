import { type ModalidadAcceso, esModalidadConQr, obtenerEtiquetaModalidad } from "@eventos/shared";
import { Badge } from "../../../../components/atoms/Badge/Badge";
import { Button } from "../../../../components/atoms/Button/Button";
import { FeedbackNotice } from "../../../../components/molecules/FeedbackNotice";
import { PageBackLink } from "../../../../components/molecules/PageBackLink";
import { ModalidadAccesoHelp } from "../../../../components/molecules/ModalidadAccesoHelp";

import { QRDisplay } from "../molecules/QRDisplay";
import type { TicketStatus } from "../molecules/TicketCard";

export type TicketAssignment =
  | { kind: "seat"; label: string }
  | { kind: "equipment"; label: string }
  | { kind: "general" };

export interface DigitalTicketViewProps {
  eventName: string;
  subEventName?: string;
  date: string;
  startTime: string;
  endTime: string;
  venue: string;
  attendeeName?: string;
  status: TicketStatus;
  idModalidadAcceso?: ModalidadAcceso;
  assignment?: TicketAssignment;
  qrImageUrl?: string | null;
  backTo: string;
  onDownloadPdf?: () => void;
  onPreviewPdf?: () => void;
  isLoadingPreview?: boolean;
  isDownloadingPdf?: boolean;
}

const statusLabels: Record<TicketStatus, string> = {
  active: "Activo",
  "checked-in": "Ingresado",
  cancelled: "Cancelado",
};

const statusVariants = {
  active: "success",
  "checked-in": "secondary",
  cancelled: "error",
} as const;

export function DigitalTicketView({
                                    eventName,
                                    subEventName,
                                    date,
                                    startTime,
                                    endTime,
                                    venue,
                                    attendeeName,
                                    status,
                                    idModalidadAcceso,
                                    assignment,
                                    qrImageUrl,
                                    backTo,
                                    onDownloadPdf,
    onPreviewPdf,
    isLoadingPreview = false,
    isDownloadingPdf = false,
                                  }: DigitalTicketViewProps) {
  const isActive = status === "active";
  const requiresQr = idModalidadAcceso === undefined || esModalidadConQr(idModalidadAcceso);

  const assignmentText =
    assignment?.kind === "seat"
      ? `Asiento: ${assignment.label}`
      : assignment?.kind === "equipment"
        ? `Equipo: ${assignment.label}`
        : assignment?.kind === "general"
          ? "Admisión general — Sin asiento asignado"
          : null;

  const qrUnavailableMessage = isActive
    ? "No fue posible obtener el código QR de este boleto. Contacta al organizador."
    : "El código QR de este boleto no está habilitado para el ingreso.";

  return (
    <section className="eventos-digital-motion mx-auto max-w-6xl space-y-8">
      <header className="space-y-4">
        <PageBackLink
          to={backTo}
          label="Volver a Mis Boletos"
        />

        <h1 className="font-merriweather text-3xl font-bold">
          {requiresQr ? "Boleto Digital" : "Registro de asistencia"}
        </h1>
      </header>

      <div className="eventos-wallet grid min-w-0 grid-cols-1 items-center gap-6 rounded-xl border border-eventos-divider bg-eventos-surface p-4 sm:p-6 md:grid-cols-2 md:gap-10 md:p-10">
        <div className="eventos-wallet-info min-w-0 space-y-6">
          <div className="space-y-2">
            <h2 className="break-words font-merriweather text-2xl font-bold text-secondary">
              {eventName}
            </h2>

            {subEventName && (
              <p className="font-merriweather text-lg">
                {subEventName}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={statusVariants[status]}>
                {statusLabels[status]}
              </Badge>
              {idModalidadAcceso !== undefined && (
                <Badge variant="secondary">
                  {obtenerEtiquetaModalidad(idModalidadAcceso)}
                </Badge>
              )}
            </div>
          </div>

          {idModalidadAcceso !== undefined && (
            <ModalidadAccesoHelp idModalidadAcceso={idModalidadAcceso} />
          )}

          <dl className="space-y-4 text-sm">
            <div>
              <dt className="font-semibold">Fecha</dt>
              <dd>{date}</dd>
            </div>

            <div>
              <dt className="font-semibold">Horario</dt>
              <dd>
                {startTime} - {endTime} hrs
              </dd>
            </div>

            {attendeeName && (
              <div>
                <dt className="font-semibold">Nombre</dt>
                <dd>{attendeeName}</dd>
              </div>
            )}

            <div>
              <dt className="font-semibold">Espacio del evento</dt>
              <dd>{venue}</dd>
            </div>

            {assignmentText && (
              <div>
                <dt className="font-semibold">Lugar asignado</dt>
                <dd>{assignmentText}</dd>
              </div>
            )}
          </dl>
        </div>

        {requiresQr ? (
          <div className="eventos-wallet-stub min-w-0 space-y-3">
            <QRDisplay
              imageUrl={qrImageUrl}
              isUsable={isActive}
              unavailableMessage={qrUnavailableMessage}
            />
            {isActive && qrImageUrl && (
              <p className="mx-auto max-w-sm text-center text-sm font-medium text-eventos-body-text">
                Muestra este código QR al personal de logística en la entrada.
              </p>
            )}
          </div>
        ) : (
          <FeedbackNotice variant="warning" title="Registro nominal sin código QR">
            Esta actividad utiliza registro simple y no genera código QR ni boleto en PDF. Tu asistencia se valida directamente en la lista de acceso.
          </FeedbackNotice>
        )}
      </div>

      {requiresQr && isActive && qrImageUrl && (onPreviewPdf || onDownloadPdf) && (
      <div className="eventos-digital-motion-actions flex flex-wrap gap-3">
        {requiresQr && isActive && qrImageUrl && onPreviewPdf && (
          <Button
            text="Vista previa PDF"
            onClick={onPreviewPdf}
            loading={isLoadingPreview}
            loadingText="Abriendo..."
          />
        )}

        {requiresQr && isActive && qrImageUrl && onDownloadPdf && (
          <Button
            text="Descargar PDF"
            onClick={onDownloadPdf}
            loading={isDownloadingPdf}
            loadingText="Descargando..."
          />
        )}

      </div>
      )}
    </section>
  );
}

export default DigitalTicketView;