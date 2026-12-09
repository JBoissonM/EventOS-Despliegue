
import { useEffect, useId, useRef } from "react";
import { Link } from "react-router";
import { type ModalidadAcceso, esModalidadConQr } from "@eventos/shared";
import { Button } from "../../../../components/atoms/Button/Button";

export interface ReservationSuccessDialogProps {
  isOpen: boolean;
  eventName: string;
  seatLabel?: string | null;
  ticketId?: number | null;
  qr?: string | null;
  idModalidadAcceso?: ModalidadAcceso;
  onClose: () => void;
  onViewTicket?: () => void;
}

export function ReservationSuccessDialog({
                                           isOpen,
                                           eventName,
                                           seatLabel,
                                           ticketId,
                                           qr,
                                           idModalidadAcceso,
                                           onClose,
                                           onViewTicket,
                                         }: ReservationSuccessDialogProps) {
  const requiresQr = idModalidadAcceso === undefined
    ? Boolean(qr)
    : esModalidadConQr(idModalidadAcceso);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="
        m-auto w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-xl
        border-0 bg-eventos-surface p-6 text-eventos-ink
        shadow-xl backdrop:bg-eventos-ink/50
      "
    >
      <div className="space-y-5">
        <div className="space-y-3 text-center">
          <div
            aria-hidden="true"
            className="
              mx-auto flex h-14 w-14
              items-center justify-center rounded-full
              bg-eventos-secondary-light
              text-2xl text-secondary
            "
          >
            ✓
          </div>

          <h2
            id={titleId}
            className="font-merriweather text-xl font-bold"
          >
            {seatLabel ? "Asiento reservado" : "¡Lugar reservado!"}
          </h2>

          <p
            id={descriptionId}
            className="font-merriweather text-sm leading-relaxed"
          >
            Tu reservación para {eventName} se registró correctamente.
            {ticketId && (
              <span className="mt-2 block font-semibold">
                {requiresQr ? `Boleto #${ticketId}` : `Registro #${ticketId}`}
              </span>
            )}
            {requiresQr ? (
              <span className="mt-2 block text-xs text-eventos-muted-text">
                Enviamos tu boleto digital a tu correo electrónico (revisa SPAM si
                no lo ves). También puedes consultarlo cuando quieras en{" "}
                <Link
                  to="/asistente/boletos"
                  onClick={onClose}
                  className="font-semibold text-eventos-primary underline"
                >
                  Mis Boletos
                </Link>
                .
              </span>
            ) : (
              <span className="mt-2 block text-xs text-eventos-muted-text">
                Enviamos tu confirmación a tu correo electrónico (revisa SPAM si
                no lo ves). Esta modalidad no genera código QR; el día del evento
                preséntate con tu registro o consúltalo en{" "}
                <Link
                  to="/asistente/boletos"
                  onClick={onClose}
                  className="font-semibold text-eventos-primary underline"
                >
                  Mis Boletos
                </Link>
                .
              </span>
            )}
            {seatLabel && (
              <span className="mt-2 block font-semibold">
                Asiento: {seatLabel}
              </span>
            )}
          </p>
        </div>

        {requiresQr && qr && (
          <div className="mx-auto max-w-44 space-y-2 text-center">
            <img className="eventos-qr-surface mx-auto w-full rounded-md border border-eventos-panel-border" src={qr.startsWith("data:image/") ? qr : `data:image/png;base64,${qr}`} alt={`Código QR del boleto ${ticketId ?? "reservado"}`} />
            <p className="text-xs text-eventos-muted-text">Muestra este código QR al personal de logística en la entrada.</p>
          </div>
        )}

        <div className="space-y-2 text-center text-sm text-eventos-body-text">
          <p>
            {requiresQr
              ? "Tu boleto está disponible en Mis boletos."
              : "Tu registro está disponible en Mis boletos."}
          </p>
          <p className="text-xs text-eventos-muted-text">
            Revisa también tu correo electrónico y la carpeta de spam para consultar la confirmación.
          </p>
        </div>

        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/asistente/boletos"
            onClick={onClose}
            className="inline-flex min-h-11 items-center justify-center rounded-md bg-eventos-primary px-5 py-2 font-semibold text-eventos-on-primary hover:bg-eventos-action-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary"
          >
            Ir a Mis boletos
          </Link>
          {onViewTicket && Boolean(qr) && requiresQr && (
            <Button
              text="Ver código QR"
              variant="outline"
              onClick={onViewTicket}
            />
          )}

          <Button
            text="Aceptar"
            variant="outline"
            onClick={onClose}
          />
        </div>
      </div>
    </dialog>
  );
}

export default ReservationSuccessDialog;
