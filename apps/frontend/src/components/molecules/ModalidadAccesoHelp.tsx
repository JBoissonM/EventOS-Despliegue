import { Info } from "lucide-react";
import {
  DESCRIPCIONES_MODALIDAD,
  esLaboratorioRecinto,
  ETIQUETAS_MODALIDAD,
  ModalidadAcceso,
  RecintoId,
} from "@eventos/shared";

interface ModalidadAccesoHelpProps {
  idRecinto?: number;
  idModalidadAcceso?: ModalidadAcceso;
  className?: string;
  embedded?: boolean;
  emptyText?: string;
  hideTitle?: boolean;
}

function obtenerNotaRecinto(idRecinto?: number): string | null {
  if (!idRecinto) return null;
  if (esLaboratorioRecinto(idRecinto)) {
    return "Por control de equipos, los laboratorios utilizan únicamente QR Admisión general.";
  }
  if (idRecinto === RecintoId.SALA_14) {
    return "Sala 14 permite Acceso libre, Registro simple sin QR o QR Admisión general (sin mapa de asientos).";
  }
  if (idRecinto === RecintoId.AUDITORIO) {
    return "El Auditorio permite elegir entre Acceso libre, Registro simple sin QR, QR Admisión general o QR con mapa de asientos.";
  }
  return null;
}

export function ModalidadAccesoHelp({
  idRecinto,
  idModalidadAcceso,
  className = "",
  embedded = false,
  emptyText,
  hideTitle = false,
}: ModalidadAccesoHelpProps) {
  const descripcion =
    idModalidadAcceso !== undefined
      ? DESCRIPCIONES_MODALIDAD[idModalidadAcceso]
      : null;
  const etiqueta =
    idModalidadAcceso !== undefined
      ? ETIQUETAS_MODALIDAD[idModalidadAcceso]
      : null;
  const notaRecinto = obtenerNotaRecinto(idRecinto);
  const textoVacio =
    emptyText ??
    (embedded
      ? "Selecciona un espacio para consultar su aforo y las modalidades de acceso disponibles."
      : null);

  if (!descripcion && !notaRecinto && !textoVacio) {
    return null;
  }

  return (
    <div
      role="note"
      className={
        embedded
          ? `flex items-start gap-2 text-sm leading-relaxed text-eventos-body-text ${className}`
          : `flex items-start gap-2.5 rounded-md border border-eventos-panel-border bg-eventos-panel-surface px-3.5 py-2.5 text-sm leading-relaxed text-eventos-body-text ${className}`
      }
    >
      {!embedded && (
        <Info
          size={18}
          className="mt-0.5 shrink-0 text-eventos-secondary"
          aria-hidden="true"
        />
      )}
      <div className="space-y-1">
        {etiqueta && descripcion && (
          <p>
            {!hideTitle && (
              <>
                <strong className="text-eventos-ink">{etiqueta}:</strong>{" "}
              </>
            )}
            {descripcion}
          </p>
        )}
        {notaRecinto && (!etiqueta || esLaboratorioRecinto(idRecinto)) && (
          <p className={etiqueta ? "text-eventos-muted-text" : undefined}>
            {notaRecinto}
          </p>
        )}
        {!descripcion && !notaRecinto && textoVacio && <p>{textoVacio}</p>}
      </div>
    </div>
  );
}
