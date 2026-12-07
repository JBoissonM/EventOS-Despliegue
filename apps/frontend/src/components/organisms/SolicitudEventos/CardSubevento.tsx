import {
  esLaboratorioRecinto,
  ETIQUETAS_MODALIDAD,
  obtenerModalidadesPermitidasPorRecinto,
  ordenarRecintosLogicamente,
  RecintoId,
} from "@eventos/shared";
import { FormField } from "../../molecules/FormField";
import { CupoMaximoField } from "../../molecules/CupoMaximoField";
import { TOOLTIP_FECHA_ANTICIPACION } from "../../molecules/EventoTooltipsContent";
import { ModalidadAccesoHelp } from "../../molecules/ModalidadAccesoHelp";
import { Select } from "../../atoms/Select/Select";
import type {
  CamposSubeventoTocados,
  CampoSubevento,
  SubeventoFormData,
  ErroresSubevento,
} from "../../../features/events/SolicitudEventos";
import { DateInput } from "../../atoms/DateInput/DateInput";
import Button from "../../atoms/Button/Button";
import { SpaceRequerimentsDialog } from "../../organisms/SpaceRequirementsDialog/SpaceRequerimentsDialog";
import { useEffect, useRef, useState } from "react";
import { ModalSubevento } from "../ModalSubevento/ModalSubevento";
import { apiRequest } from "../../../lib/apiClient";

interface CardSubeventoProps {
  subevento: SubeventoFormData;
  index: number;
  otrosSubeventos?: SubeventoFormData[];
  fechaInicioEvento?: string;
  isDeleting?: boolean;
  mostrarLaboratorios?: boolean;
  errors: ErroresSubevento;
  touched: CamposSubeventoTocados;
  updateSubevento: (
    index: number,
    field: CampoSubevento,
    value: string,
  ) => void;
  markSubeventoTouched: (index: number, field: CampoSubevento) => void;
  onRemove: () => void;
  canRemove: boolean;
  canEdit: boolean;
}

interface EspacioInfo {
  idRecinto: number;
  nombre: string;
  aforo: number;
}

const RECINTOS_BASE: EspacioInfo[] = ordenarRecintosLogicamente([
  { idRecinto: RecintoId.AUDITORIO, nombre: "Auditorio Principal", aforo: 242 },
  { idRecinto: RecintoId.SALA_14, nombre: "Sala 14", aforo: 100 },
  {
    idRecinto: RecintoId.LABORATORIO_2104,
    nombre: "Laboratorio 2104",
    aforo: 36,
  },
  {
    idRecinto: RecintoId.LABORATORIO_2105,
    nombre: "Laboratorio 2105",
    aforo: 36,
  },
  {
    idRecinto: RecintoId.LABORATORIO_2106,
    nombre: "Laboratorio 2106",
    aforo: 36,
  },
  {
    idRecinto: RecintoId.LABORATORIO_2107,
    nombre: "Laboratorio 2107",
    aforo: 36,
  },
]);

const HORASINICIO = [
  { value: "07:00", label: "07:00" },
  { value: "07:30", label: "07:30" },
  { value: "08:00", label: "08:00" },
  { value: "08:30", label: "08:30" },
  { value: "09:00", label: "09:00" },
  { value: "09:30", label: "09:30" },
  { value: "10:00", label: "10:00" },
  { value: "10:30", label: "10:30" },
  { value: "11:00", label: "11:00" },
  { value: "11:30", label: "11:30" },
  { value: "12:00", label: "12:00" },
  { value: "12:30", label: "12:30" },
  { value: "13:00", label: "13:00" },
  { value: "13:30", label: "13:30" },
  { value: "14:00", label: "14:00" },
  { value: "14:30", label: "14:30" },
  { value: "15:00", label: "15:00" },
  { value: "15:30", label: "15:30" },
  { value: "16:00", label: "16:00" },
  { value: "16:30", label: "16:30" },
  { value: "17:00", label: "17:00" },
  { value: "17:30", label: "17:30" },
  { value: "18:00", label: "18:00" },
  { value: "18:30", label: "18:30" },
  { value: "19:00", label: "19:00" },
  { value: "19:30", label: "19:30" },
  { value: "20:00", label: "20:00" },
  { value: "20:30", label: "20:30" },
  { value: "21:00", label: "21:00" },
];

const HORASFIN = [
  { value: "08:00", label: "08:00" },
  { value: "08:30", label: "08:30" },
  { value: "09:00", label: "09:00" },
  { value: "09:30", label: "09:30" },
  { value: "10:00", label: "10:00" },
  { value: "10:30", label: "10:30" },
  { value: "11:00", label: "11:00" },
  { value: "11:30", label: "11:30" },
  { value: "12:00", label: "12:00" },
  { value: "12:30", label: "12:30" },
  { value: "13:00", label: "13:00" },
  { value: "13:30", label: "13:30" },
  { value: "14:00", label: "14:00" },
  { value: "14:30", label: "14:30" },
  { value: "15:00", label: "15:00" },
  { value: "15:30", label: "15:30" },
  { value: "16:00", label: "16:00" },
  { value: "16:30", label: "16:30" },
  { value: "17:00", label: "17:00" },
  { value: "17:30", label: "17:30" },
  { value: "18:00", label: "18:00" },
  { value: "18:30", label: "18:30" },
  { value: "19:00", label: "19:00" },
  { value: "19:30", label: "19:30" },
  { value: "20:00", label: "20:00" },
  { value: "20:30", label: "20:30" },
  { value: "21:00", label: "21:00" },
  { value: "21:30", label: "21:30" },
  { value: "22:00", label: "22:00" },
];

interface HorarioOcupadoAgenda {
  horaInicio: string;
  horaFin: string;
}

function horaEnMinutos(hora: string): number {
  const [horas, minutos] = hora.slice(0, 5).split(":").map(Number);
  return horas * 60 + minutos;
}

function seTraslapan(
  horaInicio: string,
  horaFin: string,
  otraHoraInicio: string,
  otraHoraFin: string,
): boolean {
  return (
    horaEnMinutos(horaInicio) < horaEnMinutos(otraHoraFin) &&
    horaEnMinutos(otraHoraInicio) < horaEnMinutos(horaFin)
  );
}

function obtenerFechaHoraActualCdmx(): {
  fechaHoy: string;
  minutosActuales: number;
} {
  const ahora = new Date();
  const fechaHoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(ahora);
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: "America/Mexico_City",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(ahora);
  const horas = Number(partes.find((p) => p.type === "hour")?.value ?? "0");
  const minutos = Number(partes.find((p) => p.type === "minute")?.value ?? "0");

  return {
    fechaHoy,
    minutosActuales: horas * 60 + minutos,
  };
}

function sumarDias(fechaStr: string, dias: number): string {
  if (!fechaStr) return "";
  const [y, m, d] = fechaStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + dias);
  return date.toISOString().split("T")[0];
}

export function CardSubevento(props: CardSubeventoProps) {
  const mostrarLaboratorios = props.mostrarLaboratorios;
  const { errors, touched, subevento, index } = props;
  const otrosSubeventos = (props.otrosSubeventos ?? []).filter(
    (otro) =>
      otro.fecha === subevento.fecha &&
      otro.idRecinto === subevento.idRecinto &&
      otro.horaInicio &&
      otro.horaFin,
  );
  const [mostrarModalEspacio, setMostrarModalEspacio] = useState(false);
  const [mostrarModalSubevento, setMostrarModalSubevento] = useState(false);
  const [espacios, setEspacios] = useState<EspacioInfo[]>(RECINTOS_BASE);
  const [agendaOcupada, setAgendaOcupada] = useState<HorarioOcupadoAgenda[]>(
    [],
  );
  const [cargandoAgenda, setCargandoAgenda] = useState(false);
  const [errorAgenda, setErrorAgenda] = useState(false);

  const horaInicioRef = useRef(subevento.horaInicio);
  horaInicioRef.current = subevento.horaInicio;
  const horaFinRef = useRef(subevento.horaFin);
  horaFinRef.current = subevento.horaFin;
  const otrosSubeventosRef = useRef(otrosSubeventos);
  otrosSubeventosRef.current = otrosSubeventos;
  const updateSubeventoRef = useRef(props.updateSubevento);
  updateSubeventoRef.current = props.updateSubevento;

  const fechaRef = useRef(subevento.fecha);
  const fechaInputRef = useRef<HTMLInputElement>(null);
  const espacioSelectRef = useRef<HTMLSelectElement>(null);
  const horaInicioSelectRef = useRef<HTMLSelectElement>(null);
  const horaFinSelectRef = useRef<HTMLSelectElement>(null);
  const modalidadSelectRef = useRef<HTMLSelectElement>(null);
  const navegacionFlechas = useRef(false);

  const enfocarSiguiente = (
    ref: React.RefObject<HTMLSelectElement | HTMLInputElement | null>,
  ) => {
    requestAnimationFrame(() => {
      const el = ref.current;
      if (el && !el.disabled) {
        el.focus();
      }
    });
  };

  const manejarTecladoSelect = (
    e: React.KeyboardEvent<HTMLSelectElement>,
    siguienteRef: React.RefObject<HTMLSelectElement | HTMLInputElement | null>,
  ) => {
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      navegacionFlechas.current = true;
      return;
    }
    navegacionFlechas.current = false;
    if (e.key === "Enter" && e.currentTarget.value) {
      enfocarSiguiente(siguienteRef);
    }
  };

  const manejarCambioConAutoFoco = (
    campo: CampoSubevento,
    valor: string,
    siguienteRef: React.RefObject<HTMLSelectElement | HTMLInputElement | null>,
  ) => {
    props.updateSubevento(index, campo, valor);
    if (!navegacionFlechas.current && valor) {
      enfocarSiguiente(siguienteRef);
    }
  };

  useEffect(() => {
    let activo = true;
    const cargarEspacios = async () => {
      try {
        const respuesta = await apiRequest<
          Array<{ idRecinto: number; nombre: string; aforo: number }>
        >("espacios/disponibles");
        if (activo && Array.isArray(respuesta) && respuesta.length > 0) {
          setEspacios(ordenarRecintosLogicamente(respuesta));
        }
      } catch {}
    };
    void cargarEspacios();
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    if (!subevento.idRecinto || !subevento.fecha) {
      setAgendaOcupada([]);
      setCargandoAgenda(false);
      setErrorAgenda(false);
      return;
    }

    const controller = new AbortController();
    setAgendaOcupada([]);
    setCargandoAgenda(true);
    setErrorAgenda(false);

    const cargarAgenda = async () => {
      try {
        const respuesta = await apiRequest<{
          agenda?: HorarioOcupadoAgenda[];
        }>(
          `espacios/${subevento.idRecinto}/horarios-disponibles?fecha=${encodeURIComponent(subevento.fecha)}`,
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;

        const agenda = Array.isArray(respuesta?.agenda) ? respuesta.agenda : [];
        setAgendaOcupada(agenda);

        const inicioActual = horaInicioRef.current;
        const finActual = horaFinRef.current;
        const bloquesOcupadosActuales: HorarioOcupadoAgenda[] = [
          ...agenda,
          ...otrosSubeventosRef.current.map((otro) => ({
            horaInicio: otro.horaInicio,
            horaFin: otro.horaFin,
          })),
        ];
        if (inicioActual && bloquesOcupadosActuales.length > 0) {
          const inicioSigueDisponible = HORASFIN.some(
            ({ value: horaFin }) =>
              horaEnMinutos(horaFin) > horaEnMinutos(inicioActual) &&
              !bloquesOcupadosActuales.some((bloque) =>
                seTraslapan(
                  inicioActual,
                  horaFin,
                  bloque.horaInicio,
                  bloque.horaFin,
                ),
              ),
          );

          if (!inicioSigueDisponible) {
            updateSubeventoRef.current?.(index, "horaInicio", "");
          } else if (
            finActual &&
            bloquesOcupadosActuales.some((bloque) =>
              seTraslapan(
                inicioActual,
                finActual,
                bloque.horaInicio,
                bloque.horaFin,
              ),
            )
          ) {
            updateSubeventoRef.current?.(index, "horaFin", "");
          }
        }
      } catch {
        if (!controller.signal.aborted) {
          setAgendaOcupada([]);
          setErrorAgenda(true);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCargandoAgenda(false);
        }
      }
    };

    void cargarAgenda();
    return () => controller.abort();
  }, [index, subevento.fecha, subevento.idRecinto]);

  const opcionesRecintos = ordenarRecintosLogicamente(espacios).map(
    (recinto) => ({
      value: String(recinto.idRecinto),
      label: recinto.nombre,
    }),
  );

  const recintoSeleccionado = espacios.find(
    (recinto) => recinto.idRecinto === Number(subevento.idRecinto),
  );

  const { fechaHoy } = obtenerFechaHoraActualCdmx();
  const fechaMinima = sumarDias(fechaHoy, 1);

  const bloquesOcupados: HorarioOcupadoAgenda[] = [
    ...agendaOcupada,
    ...otrosSubeventos.map((otro) => ({
      horaInicio: otro.horaInicio,
      horaFin: otro.horaFin,
    })),
  ];

  const horaDisponible = (horaInicio: string, horaFin: string) =>
    !bloquesOcupados.some((bloque) =>
      seTraslapan(horaInicio, horaFin, bloque.horaInicio, bloque.horaFin),
    );

  const horasInicioDisponibles = HORASINICIO.filter(({ value: horaInicio }) => {
    return HORASFIN.some(
      ({ value: horaFin }) =>
        horaEnMinutos(horaFin) > horaEnMinutos(horaInicio) &&
        horaDisponible(horaInicio, horaFin),
    );
  });

  const horasFinDisponibles = HORASFIN.filter(
    ({ value: horaFin }) =>
      subevento.horaInicio &&
      horaEnMinutos(horaFin) > horaEnMinutos(subevento.horaInicio) &&
      horaDisponible(subevento.horaInicio, horaFin),
  );

  const anioActual = new Date().getFullYear();
  const FECHA_FIN_SEMESTRE = `${anioActual}-12-19`;

  const fechaInicio = props.fechaInicioEvento;
  let minFecha = fechaMinima;
  let maxFecha = FECHA_FIN_SEMESTRE;

  if (index > 0 && fechaInicio) {
    minFecha = fechaInicio > fechaMinima ? fechaInicio : fechaMinima;
    const max15Dias = sumarDias(fechaInicio, 14);
    maxFecha = max15Dias < FECHA_FIN_SEMESTRE ? max15Dias : FECHA_FIN_SEMESTRE;
  }

  const esLab = esLaboratorioRecinto(subevento.idRecinto);
  const pasos = [
    {
      label: "el espacio",
      listo: Boolean(subevento.idRecinto) && !errors.idRecinto,
    },
    { label: "la fecha", listo: Boolean(subevento.fecha) && !errors.fecha },
    {
      label: "la hora de inicio",
      listo: Boolean(subevento.horaInicio) && !errors.horaInicio,
    },
    {
      label: "la hora de finalización",
      listo: Boolean(subevento.horaFin) && !errors.horaFin,
    },
    ...(!esLab
      ? [
          {
            label: "la modalidad de acceso",
            listo:
              subevento.idModalidadAcceso !== undefined &&
              !errors.idModalidadAcceso,
          },
        ]
      : []),
    ...(props.canEdit
      ? [
          {
            label: "el nombre y descripción",
            listo:
              Boolean(subevento.nombre.trim()) &&
              Boolean(subevento.descripcion.trim()) &&
              !errors.nombre &&
              !errors.descripcion,
          },
        ]
      : []),
  ];
  const totalPasos = pasos.length;
  const pasosCompletados = pasos.filter((p) => p.listo).length;
  const pasosFaltantes = totalPasos - pasosCompletados;
  const porcentaje =
    totalPasos > 0 ? Math.round((pasosCompletados / totalPasos) * 100) : 0;
  const pasoPendiente = pasos.find((p) => !p.listo);

  return (
    <div
      className={`grid space-y-3 min-w-0 grid-cols-1 gap-4 bg-eventos-primary-light rounded-md p-4 ${mostrarLaboratorios || props.canEdit || props.canRemove ? "sm:grid-cols-3 lg:grid-rows-[auto_auto_minmax(115px,auto)_minmax(100px,auto)]" : "sm:grid-cols-2"} sm:grid-cols-3 sm:p-6 lg:px-10 lg:py-8`}
    >
      <div className="col-span-full flex flex-col gap-2 rounded-lg">
        <p className="text-sm font-bold text-gray-900">
          {pasosFaltantes === 0
            ? `Completado`
            : `Paso ${pasosCompletados + 1} de ${totalPasos}`}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-gray-700">
          <span className="text-sm text-black">
            {pasoPendiente
              ? `Selecciona ${pasoPendiente.label}`
              : "¡Actividad completa!"}
          </span>
          <span>{porcentaje}%</span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={porcentaje}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full overflow-hidden rounded-full bg-white"
        >
          <div
            className="h-full rounded-full bg-eventos-primary transition-all duration-300"
            style={{ width: `${porcentaje}%` }}
          />
        </div>
      </div>
      <FormField
        label="Espacio"
        htmlFor={`selectRecinto-${index}`}
        required
        tooltipLabel="Información del espacio seleccionado"
        tooltip={
          <ModalidadAccesoHelp
            idRecinto={
              subevento.idRecinto ? Number(subevento.idRecinto) : undefined
            }
            emptyText="Selecciona un espacio para consultar las modalidades de acceso disponibles según el recinto (Auditorio, Sala 14 o Laboratorios)."
            embedded
          />
        }
        mensajeAyuda={
          recintoSeleccionado
            ? `Capacidad: ${recintoSeleccionado.aforo} ${
                recintoSeleccionado.idRecinto !== RecintoId.AUDITORIO &&
                recintoSeleccionado.idRecinto !== RecintoId.SALA_14
                  ? "equipos / personas"
                  : "personas / asientos"
              }`
            : undefined
        }
        errorMessage={touched.idRecinto ? errors.idRecinto : undefined}
      >
        <Select
          id={`selectRecinto-${index}`}
          placeholder="Selecciona un espacio"
          options={opcionesRecintos}
          value={subevento.idRecinto ? String(subevento.idRecinto) : ""}
          hasError={Boolean(touched.idRecinto && errors.idRecinto)}
          onChange={(e) =>
            manejarCambioConAutoFoco("idRecinto", e.target.value, fechaInputRef)
          }
          onBlur={() => props.markSubeventoTouched(index, "idRecinto")}
          ref={espacioSelectRef}
          onMouseDown={() => {
            navegacionFlechas.current = false;
          }}
          onKeyDown={(e) => manejarTecladoSelect(e, fechaInputRef)}
        />
      </FormField>
      <FormField
        label="Fecha"
        htmlFor={`selectFecha-${index}`}
        required
        tooltip={TOOLTIP_FECHA_ANTICIPACION}
        mensajeAyuda={
          index > 0 && !fechaInicio
            ? "Selecciona primero la fecha del primer bloque"
            : index > 0
              ? "Máximo 15 días a partir de la fecha de inicio"
              : undefined
        }
        errorMessage={touched.fecha ? errors.fecha : undefined}
      >
        <DateInput
          id={`selectFecha-${index}`}
          min={minFecha}
          max={maxFecha}
          value={subevento.fecha}
          disabled={index > 0 && !fechaInicio}
          hasError={Boolean(touched.fecha && errors.fecha)}
          onValueChange={(fecha) => {
            props.updateSubevento(index, "fecha", fecha);
            if (fecha) {
              enfocarSiguiente(horaInicioSelectRef);
            }
          }}
          onBlur={() => props.markSubeventoTouched(index, "fecha")}
          ref={fechaInputRef}
        />
      </FormField>

      <FormField
        label="Hora de inicio"
        htmlFor={`selectHoraInicio-${index}`}
        required
        mensajeAyuda={
          cargandoAgenda
            ? "Consultando horarios disponibles..."
            : errorAgenda
              ? "No se pudo consultar la agenda; se validará al enviar."
              : subevento.fecha &&
                  subevento.idRecinto &&
                  horasInicioDisponibles.length === 0
                ? "No hay horarios disponibles para esta fecha y espacio."
                : undefined
        }
        errorMessage={touched.horaInicio ? errors.horaInicio : undefined}
      >
        <Select
          id={`selectHoraInicio-${index}`}
          placeholder="Selecciona la hora de inicio"
          options={horasInicioDisponibles}
          value={subevento.horaInicio}
          disabled={!subevento.fecha || !subevento.idRecinto}
          hasError={Boolean(touched.horaInicio && errors.horaInicio)}
          onChange={(e) =>
            manejarCambioConAutoFoco(
              "horaInicio",
              e.target.value,
              horaFinSelectRef,
            )
          }
          onBlur={() => props.markSubeventoTouched(index, "horaInicio")}
          ref={horaInicioSelectRef}
          onMouseDown={() => {
            navegacionFlechas.current = false;
          }}
          onKeyDown={(e) => manejarTecladoSelect(e, horaFinSelectRef)}
        />
      </FormField>

      <CupoMaximoField
        id={`inputCupoMaximo-${index}`}
        idRecinto={subevento.idRecinto}
        aforoRecinto={recintoSeleccionado?.aforo}
        idModalidadAcceso={subevento.idModalidadAcceso}
        value={subevento.cupoMaximo}
        required
        errorMessage={touched.cupoMaximo ? errors.cupoMaximo : undefined}
        hasError={Boolean(touched.cupoMaximo && errors.cupoMaximo)}
        onChangeValue={(valor) => {
          props.updateSubevento(index, "cupoMaximo", valor);
        }}
        onBlur={() => props.markSubeventoTouched(index, "cupoMaximo")}
      />

      <FormField
        label="Modalidad de acceso"
        htmlFor={`selectBoleto-${index}`}
        required
        tooltipLabel="Información de modalidad de acceso"
        tooltip={
          <ModalidadAccesoHelp
            idModalidadAcceso={subevento.idModalidadAcceso}
            emptyText={
              subevento.idRecinto
                ? "Selecciona una modalidad para ver cómo funcionará el registro y el acceso al evento."
                : "Primero selecciona un espacio. Después elige una modalidad para ver cómo funcionará el registro y acceso."
            }
            embedded
          />
        }
        errorMessage={
          touched.idModalidadAcceso ? errors.idModalidadAcceso : undefined
        }
        mensajeAyuda={
          esLaboratorioRecinto(subevento.idRecinto)
            ? "Obligatoria en laboratorios"
            : undefined
        }
      >
        <Select
          id={`selectBoleto-${index}`}
          placeholder={
            subevento.idRecinto
              ? "Selecciona una modalidad"
              : "Primero selecciona un espacio"
          }
          options={
            subevento.idRecinto
              ? obtenerModalidadesPermitidasPorRecinto(subevento.idRecinto).map(
                  (modalidad) => ({
                    value: String(modalidad),
                    label: ETIQUETAS_MODALIDAD[modalidad],
                  }),
                )
              : []
          }
          className="disabled:text-gray-500 disabled:cursor-not-allowed"
          value={
            subevento.idModalidadAcceso !== undefined
              ? String(subevento.idModalidadAcceso)
              : ""
          }
          disabled={
            !subevento.idRecinto || esLaboratorioRecinto(subevento.idRecinto)
          }
          hasError={Boolean(
            touched.idModalidadAcceso && errors.idModalidadAcceso,
          )}
          onChange={(e) =>
            props.updateSubevento(index, "idModalidadAcceso", e.target.value)
          }
          onBlur={() => props.markSubeventoTouched(index, "idModalidadAcceso")}
          ref={modalidadSelectRef}
        />
      </FormField>

      <FormField
        label="Hora de fin"
        htmlFor={`selectHoraFinal-${index}`}
        required
        mensajeAyuda={
          !cargandoAgenda &&
          !errorAgenda &&
          subevento.fecha &&
          subevento.idRecinto &&
          subevento.horaInicio &&
          horasFinDisponibles.length === 0
            ? "No hay horarios de finalización disponibles para este inicio."
            : undefined
        }
        errorMessage={touched.horaFin ? errors.horaFin : undefined}
      >
        <Select
          id={`selectHoraFinal-${index}`}
          placeholder="Selecciona la hora final"
          options={horasFinDisponibles}
          value={subevento.horaFin}
          disabled={
            !subevento.fecha || !subevento.idRecinto || !subevento.horaInicio
          }
          hasError={Boolean(touched.horaFin && errors.horaFin)}
          onChange={(e) =>
            manejarCambioConAutoFoco(
              "horaFin",
              e.target.value,
              modalidadSelectRef,
            )
          }
          onBlur={() => props.markSubeventoTouched(index, "horaFin")}
          ref={horaFinSelectRef}
          onMouseDown={() => {
            navegacionFlechas.current = false;
          }}
          onKeyDown={(e) => manejarTecladoSelect(e, modalidadSelectRef)}
        />
      </FormField>

      <div className="col-span-full flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          {mostrarLaboratorios && (
            <Button
              text="Ver detalles del laboratorio"
              type="button"
              variant="primary"
              className="w-full sm:w-auto whitespace-nowrap"
              onClick={() => setMostrarModalEspacio(true)}
            />
          )}
          {props.canEdit && (
            <div id="contenedorBotonesCard">
              <Button
                text="Agregar nombre y descripción del subevento"
                id={`botonVerInformacion-${subevento.id}`}
                variant="primary"
                type="button"
                className="w-full sm:w-auto whitespace-nowrap"
                onClick={() => setMostrarModalSubevento(true)}
              />
            </div>
          )}
        </div>

        {props.canRemove && !props.isDeleting && (
          <Button
            text="Eliminar fecha"
            id={`botonEliminarFecha-${subevento.id}`}
            type="button"
            variant="danger"
            className="w-full sm:w-auto whitespace-nowrap sm:ml-auto"
            onClick={props.onRemove}
          />
        )}
      </div>

      <SpaceRequerimentsDialog
        mostrar={mostrarModalEspacio}
        laboratorio={recintoSeleccionado?.nombre ?? "Espacio seleccionado"}
        id={subevento.idRecinto}
        cerrar={() => setMostrarModalEspacio(false)}
      />

      <ModalSubevento
        mostrar={mostrarModalSubevento}
        nombre={subevento.nombre}
        descripcion={subevento.descripcion}
        errores={props.errors}
        cambiarNombre={(valor) => props.updateSubevento(index, "nombre", valor)}
        cambiarDescripcion={(valor) =>
          props.updateSubevento(index, "descripcion", valor)
        }
        cerrar={() => setMostrarModalSubevento(false)}
      />
    </div>
  );
}
