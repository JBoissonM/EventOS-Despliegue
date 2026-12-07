import { AlcanceEvento } from "@eventos/shared";
import {
  TOOLTIP_ALCANCE_EVENTO,
  TOOLTIP_BANNER_EVENTO,
} from "../../molecules/EventoTooltipsContent";
import { FormField } from "../../molecules/FormField";
import { FormHeader } from "../../molecules/FormHeader";
import { Select } from "../../atoms/Select/Select";
import { TextArea } from "../../atoms/TextArea/TextArea";
import { Input } from "../../atoms/Input/Input";
import { InputFile } from "../../atoms/InputFile/InputFile";
import type {
  CampoTextoFormulario,
  FormularioSolicitudData,
  PropsValidacionFormulario,
} from "../../../features/events/SolicitudEventos";

interface SeccionDatosEventoProps extends PropsValidacionFormulario {
  form: FormularioSolicitudData;
  posterResetKey?: number;
  actualizarCampo: (field: CampoTextoFormulario, value: string) => void;
  actualizarPoster: (poster: File | null) => void;
}

const CATEGORIAS = [
  { value: String(AlcanceEvento.PUBLICO), label: "Público" },
  { value: String(AlcanceEvento.INTERNO), label: "Interno" },
  { value: String(AlcanceEvento.PRIVADO), label: "Privado" },
];

export function SeccionDatosEvento({
  form,
  posterResetKey = 0,
  actualizarCampo,
  actualizarPoster,
  errores: errors,
  touched,
  esTocado: markTouched,
}: SeccionDatosEventoProps) {
  return (
    <section className="space-y-5 rounded-md bg-white border border-gray-200 shadow-md p-5">
      <FormHeader
        titulo="Datos del evento"
        descripcion="Ingresa la información principal de tu evento, la visibilidad que tendrá en la cartelera y el beneficio que aporta a la comunidad politécnica para que Subdirección evalúe tu solicitud."
      />
      <div className="flex gap-2">
        <span className="block text-xs text-red-500">*</span>
        <span className="block text-xs">Campos obligatorios</span>
      </div>
      {/*       bg-white rounded-md border border-gray-200 shadow-md
       */}{" "}
      <div
        id="camposEvento"
        className="grid min-w-0 grid-cols-1 gap-6 md:grid-cols-3 xl:grid-cols-3"
      >
        <div
          id="camposIzquierda"
          className="flex min-w-0 flex-1 flex-col gap-1"
        >
          <FormField
            label="Nombre del evento"
            htmlFor="campoNombreEvento"
            //mensajeAyuda="Nombre del solicitante"
            required
            errorMessage={touched.nombre ? errors.nombre : undefined}
          >
            <Input
              id="campoNombreEvento"
              type="text"
              placeholder="Ingresa el nombre del evento"
              value={form.nombre}
              maxLength={151}
              hasError={Boolean(touched.nombre && errors.nombre)}
              onChange={(e) => actualizarCampo("nombre", e.target.value)}
              onBlur={() => markTouched("nombre")}
            />
          </FormField>

          <FormField
            label="Alcance del evento"
            htmlFor="selectCategoria"
            required
            tooltipLabel="Información sobre el alcance del evento"
            tooltip={TOOLTIP_ALCANCE_EVENTO}
            errorMessage={touched.idAlcance ? errors.idAlcance : undefined}
          >
            <Select
              id="selectCategoria"
              placeholder="Ingresa el alcance del evento"
              options={CATEGORIAS}
              value={form.idAlcance}
              hasError={Boolean(touched.idAlcance && errors.idAlcance)}
              onChange={(e) => actualizarCampo("idAlcance", e.target.value)}
              onBlur={() => markTouched("idAlcance")}
            />
          </FormField>

          <FormField
            label="Banner del evento"
            htmlFor="campoPoster"
            required
            tooltip={TOOLTIP_BANNER_EVENTO}
            errorMessage={touched.rutaPoster ? errors.rutaPoster : undefined}
          >
            <p className="text-xs text-gray-600 font-merriweather">
              Formatos permitidos: JPG, JPEG o PNG · Proporción 16:9 ·
              Resolución mínima: 1280 x 720 px.
            </p>
            <InputFile
              key={posterResetKey}
              id="campoPoster"
              accept=".jpg,.jpeg,.png"
              hasError={Boolean(touched.rutaPoster && errors.rutaPoster)}
              onChange={(e) => actualizarPoster(e.target.files?.[0] ?? null)}
              onBlur={() => markTouched("rutaPoster")}
            />
          </FormField>
        </div>

        <div
          id="apartadoDescripcion"
          className="flex h-full min-w-0 flex-col gap-[15px] [&>div]:flex-1 "
        >
          <p className="text-justify text-xs font-merriweather">
            La descripción del evento debe mencionar brevemente las actividades
            que se vayan a realizar a lo largo del evento. Máximo 500 caracteres
            y mínimo 10 caracteres
          </p>
          <FormField
            label="Descripción del evento"
            htmlFor="campoDescripcion"
            required
            errorMessage={touched.descripcion ? errors.descripcion : undefined}
          >
            <TextArea
              id="campoDescripcion"
              placeholder="Ingresa la descripción del evento"
              className="flex-1 resize-none"
              hasError={Boolean(touched.descripcion && errors.descripcion)}
              value={form.descripcion}
              onChange={(e) => actualizarCampo("descripcion", e.target.value)}
              maxLength={501}
              onBlur={() => markTouched("descripcion")}
            />
          </FormField>
        </div>

        <div
          id="apartadoJustificacion"
          className="flex h-full min-w-0 flex-col gap-[15px] [&>div]:flex-1"
        >
          <p className="text-justify text-xs font-merriweather">
            La justificación debe destacar los beneficios que el evento traerá a
            la comunidad politécnica y al público en general. Máximo 500
            caracteres y mínimo 10 caracteres
          </p>
          <FormField
            label="Justificación"
            htmlFor="campoJustificacion"
            required
            errorMessage={
              touched.justificacion ? errors.justificacion : undefined
            }
          >
            <TextArea
              id="campoJustificacion"
              placeholder="Ingresa la justificación"
              maxLength={501}
              className="flex-1 resize-none"
              hasError={Boolean(touched.justificacion && errors.justificacion)}
              value={form.justificacion}
              onChange={(e) => actualizarCampo("justificacion", e.target.value)}
              onBlur={() => markTouched("justificacion")}
            />
          </FormField>
        </div>
      </div>
    </section>
  );
}
