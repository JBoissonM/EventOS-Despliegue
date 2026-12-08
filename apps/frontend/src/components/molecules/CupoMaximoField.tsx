import {
  ModalidadAcceso,
  permiteCupoConfigurable,
  validarCupoMaximo,
} from "@eventos/shared";
import { Input } from "../atoms/Input/Input";
import { FormField } from "./FormField";

interface CupoMaximoFieldProps {
  id: string;
  idRecinto?: number;
  aforoRecinto?: number;
  idModalidadAcceso?: ModalidadAcceso;
  value: number | string | null | undefined;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  labelClassName?: string;
  errorMessage?: string;
  hasError?: boolean;
  onChangeValue: (valor: string) => void;
  onBlur?: () => void;
}

const SOLO_DIGITOS_REGEX = /^\d*$/;
const NOTACION_CIENTIFICA_REGEX = /[eE+\-.,]/;

export function CupoMaximoField({
  id,
  idRecinto,
  aforoRecinto,
  idModalidadAcceso,
  value,
  disabled = false,
  readOnly = false,
  required = false,
  labelClassName,
  errorMessage,
  hasError = false,
  onChangeValue,
  onBlur,
}: CupoMaximoFieldProps) {
  const tieneRecinto = Boolean(idRecinto && idRecinto > 0);
  const esMapa = idModalidadAcceso === ModalidadAcceso.QR_MAPA;
  const esLibre = idModalidadAcceso === ModalidadAcceso.ACCESO_LIBRE;
  const esConfigurable =
    tieneRecinto && permiteCupoConfigurable(idModalidadAcceso);

  const valorMostrado = !tieneRecinto
    ? ""
    : esMapa
      ? String(aforoRecinto && aforoRecinto > 0 ? aforoRecinto : 242)
      : esLibre
        ? ""
        : value === null || value === undefined
          ? ""
          : String(value);

  const placeholder = !tieneRecinto
    ? "Selecciona espacio y modalidad"
    : esLibre
      ? "Sin registro previo"
      : aforoRecinto && aforoRecinto > 0
        ? String(aforoRecinto)
        : "Ingresa el cupo";

  const mensajeAyuda = !tieneRecinto
    ? undefined
    : esMapa
      ? "Cupo fijo de 242 butacas físicas del croquis numerado."
      : esLibre
        ? "En Acceso libre no aplica límite de registros digitales."
        : esConfigurable && aforoRecinto && aforoRecinto > 0
          ? `Aforo del recinto: ${aforoRecinto} lugares.\nPuedes reducir el cupo si tu actividad lo requiere (mínimo 5 asistentes).`
          : undefined;

  const errorInmediato =
    esConfigurable && valorMostrado.trim() !== ""
      ? validarCupoMaximo(
          Number(valorMostrado),
          aforoRecinto ?? 0,
          idModalidadAcceso,
        )
      : null;
  const mensajeErrorActivo = errorMessage ?? errorInmediato ?? undefined;

  return (
    <FormField
      label="Cupo máximo de asistentes"
      htmlFor={id}
      className={labelClassName}
      readOnly={readOnly}
      required={required && esConfigurable}
      mensajeAyuda={mensajeAyuda}
      errorMessage={mensajeErrorActivo}
    >
      <Input
        id={id}
        type={esConfigurable ? "number" : "text"}
        min={esConfigurable ? 1 : undefined}
        max={
          esConfigurable && aforoRecinto && aforoRecinto > 0
            ? aforoRecinto
            : undefined
        }
        step={esConfigurable ? 1 : undefined}
        inputMode={esConfigurable ? "numeric" : undefined}
        placeholder={placeholder}
        value={valorMostrado}
        disabled={readOnly || disabled || !esConfigurable}
        hasError={hasError || Boolean(mensajeErrorActivo)}
        onChange={(e) => {
          const nuevoValor = e.currentTarget.value;
          if (esConfigurable && !SOLO_DIGITOS_REGEX.test(nuevoValor)) {
            return;
          }
          onChangeValue(nuevoValor);
        }}
        onKeyDown={(e) => {
          if (
            esConfigurable &&
            !e.ctrlKey &&
            !e.metaKey &&
            !e.altKey &&
            NOTACION_CIENTIFICA_REGEX.test(e.key)
          ) {
            e.preventDefault();
          }
        }}
        onPaste={(e) => {
          if (!esConfigurable) return;
          const textoPegado = e.clipboardData.getData("text");
          if (!SOLO_DIGITOS_REGEX.test(textoPegado)) {
            e.preventDefault();
            const soloDigitos = textoPegado.replace(/\D/g, "");
            if (soloDigitos) {
              onChangeValue(soloDigitos);
            }
          }
        }}
        onBlur={onBlur}
      />
    </FormField>
  );
}
