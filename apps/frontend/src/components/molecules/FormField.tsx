import { type ReactNode } from "react";
import { InfoTooltip } from "../atoms/InfoTooltip/InfoTooltip";
import { Label } from "../atoms/Label/Label";
import { Pencil } from "lucide-react";

interface FormFieldProps {
  label?: string;
  htmlFor?: string;
  required?: boolean;
  errorMessage?: string;
  children: ReactNode;
  mensajeAyuda?: string;
  readOnly?: boolean;
  className?: string;
  info?: ReactNode;
  tooltip?: ReactNode;
  editable?: ReactNode;
  tooltipLabel?: string;
  tooltipVariant?: "icon" | "ayuda";
}

export function FormField({
  label,
  htmlFor,
  required = false,
  errorMessage,
  children,
  mensajeAyuda,
  readOnly,
  className = "",
  info,
  tooltip,
  editable,
  tooltipLabel,
  tooltipVariant = "icon",
}: FormFieldProps) {
  return (
    <div className="flex min-w-0 flex-col justify-start gap-1.5">
      {label && (
        <div className="mb-1 flex min-h-7 flex-wrap items-center gap-2">
          <Label
            className={`!mb-0 ${className}`}
            htmlFor={htmlFor}
            required={required}
            readOnly={readOnly}
          >
            {label}
          </Label>
          {/*      {editable && (
            <Pencil
              size={14}
              aria-hidden="true"
              className="shrink-0 translate-y-[-2px]"
            />
          )} */}
          {tooltip && (
            <InfoTooltip
              content={tooltip}
              variant={tooltipVariant}
              ariaLabel={tooltipLabel ?? `Información sobre ${label}`}
            />
          )}
          {info}
        </div>
      )}
      {children}
      {!readOnly && (
        <span
          aria-live="polite"
          className={`font-merriweather mt-1 block min-h-5 whitespace-pre-line text-[13px] leading-5 sm:text-sm ${
            errorMessage ? "text-eventos-error" : "text-black"
          }`}
        >
          {errorMessage ?? mensajeAyuda}
        </span>
      )}
    </div>
  );
}
