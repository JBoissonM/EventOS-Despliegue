import { SeccionDatosEvento } from "../../components/organisms/SolicitudEventos/SeccionDatosEvento";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { SeccionSubeventos } from "../../components/organisms/SolicitudEventos/SeccionSubeventos";
import Button from "../../components/atoms/Button/Button";
import { useNavigate } from "react-router";
import { Modal } from "../../components/molecules/Modal";
import {
  esLaboratorioRecinto,
  ModalidadAcceso,
  normalizarCupoMaximo,
  permiteCupoConfigurable,
  RecintoId,
  validarCupoMaximo,
  validarModalidadEnRecinto,
  type Recinto,
  type SubeventoPayload,
} from "@eventos/shared";
import { ModalMotivoUrgente } from "../../components/organisms/ModalMotivoUrgente/ModalMotivoUrgente";
import { API_BASE_URL, apiRequest } from "../../lib/apiClient";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { PageContainer } from "../../components/templates/PageContainer";

export type SubeventoFormData = SubeventoPayload & { id: number };

export interface FormularioSolicitudData {
  nombre: string;
  idAlcance: string;
  justificacion: string;
  descripcion: string;
  rutaPoster: File | null;
  subEventos: SubeventoFormData[];
  hayFechaUrgente: boolean;
}

interface EstadoPerfilVerificacion {
  cuenta?: string;
  verificacionVigente?: boolean;
}

export type CampoFormulario = Exclude<
  keyof FormularioSolicitudData,
  "subEventos"
>;
export type CampoTextoFormulario = Exclude<CampoFormulario, "rutaPoster">;

export type ErroresFormulario = Partial<Record<CampoFormulario, string>>;
export type mensajesAyuda = Partial<Record<CampoFormulario, string>>;
export type CamposTocados = Partial<Record<CampoFormulario, boolean>>;
export type CampoSubevento = Exclude<keyof SubeventoFormData, "id">;
export type ErroresSubevento = Partial<Record<CampoSubevento, string>>;
export type CamposSubeventoTocados = Partial<Record<CampoSubevento, boolean>>;

export interface PropsValidacionFormulario {
  errores: ErroresFormulario;
  touched: CamposTocados;
  esTocado: (field: CampoFormulario) => void;
}

export interface PropsSubeventosFormulario {
  hayFechaUrgente: boolean;
  mostrarLaboratorios: boolean;
  subEventos: SubeventoFormData[];
  erroresSubeventos: ErroresSubevento[];
  subeventoTocado: CamposSubeventoTocados[];
  updateSubevento: (
    index: number,
    field: CampoSubevento,
    value: string,
  ) => void;
  markSubeventoTouched: (index: number, field: CampoSubevento) => void;
  addSubevento: () => void;
  removeSubevento: (index: number) => void;
}

let siguienteIdSubevento = 0;

const crearSubevento = (): SubeventoFormData => ({
  id: siguienteIdSubevento++,
  nombre: "",
  descripcion: "",
  idRecinto: 0,
  fecha: "",
  horaInicio: "",
  horaFin: "",
});

function validarFormulario(form: FormularioSolicitudData): ErroresFormulario {
  const errors: ErroresFormulario = {};
  const regex = /[a-zA-Z0-9,:;¡!¿?'"()&+-/#]/;

  if (!form.nombre.trim()) {
    errors.nombre = "El nombre del evento es obligatorio.";
  } else if (form.nombre.trim().length > 150) {
    errors.nombre = "El nombre del evento no debe exceder los 150 caracteres";
  }

  if (!form.idAlcance) {
    errors.idAlcance =
      "Debe seleccionar un tipo de alcance válido para continuar";
  }

  if (!form.rutaPoster) {
    errors.rutaPoster =
      "El banner del evento es obligatorio. Debe ser JPG, JPEG o PNG con proporción 16:9 y resolución mínima de 1280 x 720 píxeles.";
  }

  if (!form.descripcion.trim()) {
    errors.descripcion = "La descripción del evento es obligatoria.";
  } else if (form.descripcion.trim().length > 500) {
    errors.descripcion = "La descripción no debe exceder los 500 caracteres";
  }

  if (!form.justificacion.trim()) {
    errors.justificacion = "La justificación del evento es obligatoria.";
  } else if (form.justificacion.trim().length > 500) {
    errors.justificacion =
      "La justificación no debe exceder los 500 caracteres";
  } else if (!regex.test(form.justificacion)) {
    errors.justificacion = "Símbolo no válido";
  }

  return errors;
}

function diferenciaFechas(fechaSeleccionada: string): number | null {
  if (!fechaSeleccionada) return null;
  const [anio, mes, dia] = fechaSeleccionada.split("-").map(Number);
  const hoy = new Date();
  const fechaSeleccionadaUTC = Date.UTC(anio, mes - 1, dia);
  const hoyUTC = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  return (fechaSeleccionadaUTC - hoyUTC) / 86_400_000;
}

const anioActual = new Date().getFullYear();
export const FECHA_FIN_SEMESTRE = `${anioActual}-12-19`;

export function diferenciaEntreFechas(f1: string, f2: string): number {
  if (!f1 || !f2) return 0;
  const [y1, m1, d1] = f1.split("-").map(Number);
  const [y2, m2, d2] = f2.split("-").map(Number);
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / 86_400_000);
}

export function sumarDias(fechaStr: string, dias: number): string {
  if (!fechaStr) return "";
  const [y, m, d] = fechaStr.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + dias);
  return date.toISOString().split("T")[0];
}

const AFORO_FALLBACK_POR_RECINTO: Record<number, number> = {
  [RecintoId.AUDITORIO]: 242,
  [RecintoId.LABORATORIO_2104]: 36,
  [RecintoId.LABORATORIO_2105]: 36,
  [RecintoId.SALA_14]: 100,
  [RecintoId.LABORATORIO_2106]: 36,
  [RecintoId.LABORATORIO_2107]: 36,
};

function validarSubeventos(
  subEventos: SubeventoFormData[],
  aforoPorRecinto: Record<number, number>,
): ErroresSubevento[] {
  const fechaInicioEvento = subEventos[0]?.fecha;
  const fechaHoy = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const fechaMinima = sumarDias(fechaHoy, 1);

  return subEventos.map((subevento, index) => {
    const errors: ErroresSubevento = {};

    if (subEventos.length > 1) {
      if (!subevento.nombre.trim()) {
        errors.nombre = "El nombre del subevento es obligatorio";
      } else if (subevento.nombre.trim().length > 150) {
        errors.nombre =
          "El nombre del subevento no debe exceder los 150 caracteres";
      }

      if (!subevento.descripcion.trim()) {
        errors.descripcion = "La descripción del subevento es obligatoria";
      } else if (subevento.descripcion.trim().length < 10) {
        errors.descripcion =
          "La descripción del subevento debe tener al menos 10 caracteres";
      } else if (subevento.descripcion.trim().length > 500) {
        errors.descripcion =
          "La descripción del subevento no debe exceder los 500 caracteres";
      }
    }

    if (!subevento.fecha) {
      errors.fecha = "Selecciona la fecha del evento";
    } else {
      if (subevento.fecha < fechaMinima) {
        errors.fecha = "La fecha del evento debe ser a partir de mañana";
      } else if (subevento.fecha > FECHA_FIN_SEMESTRE) {
        errors.fecha =
          "La fecha no debe exceder el fin de semestre (19 de diciembre)";
      } else if (index > 0 && fechaInicioEvento) {
        if (subevento.fecha < fechaInicioEvento) {
          errors.fecha = "La fecha no puede ser anterior al inicio del evento";
        } else {
          const diasDiferencia = diferenciaEntreFechas(
            fechaInicioEvento,
            subevento.fecha,
          );
          if (diasDiferencia > 14) {
            errors.fecha =
              "Un evento con varios subeventos no puede durar más de 15 días";
          }
        }
      }
    }

    if (!subevento.horaInicio) {
      errors.horaInicio = "Selecciona la hora de inicio";
    }

    if (!subevento.horaFin) {
      errors.horaFin = "Selecciona la hora final";
    }

    if (!subevento.idRecinto) {
      errors.idRecinto = "Selecciona un espacio para el evento";
    }

    if (subevento.idRecinto) {
      if (subevento.idModalidadAcceso === undefined) {
        errors.idModalidadAcceso = "Selecciona una modalidad de acceso";
      } else {
        const errorModalidad = validarModalidadEnRecinto(
          subevento.idRecinto,
          subevento.idModalidadAcceso,
        );
        if (errorModalidad) {
          errors.idModalidadAcceso = errorModalidad;
        } else if (permiteCupoConfigurable(subevento.idModalidadAcceso)) {
          const aforoRecinto = aforoPorRecinto[subevento.idRecinto] ?? 0;
          if (
            subevento.cupoMaximo === null ||
            subevento.cupoMaximo === undefined
          ) {
            errors.cupoMaximo = "Indica el cupo máximo de asistentes";
          } else {
            const errorCupo = validarCupoMaximo(
              subevento.cupoMaximo,
              aforoRecinto,
              subevento.idModalidadAcceso,
            );
            if (errorCupo) {
              errors.cupoMaximo = errorCupo;
            }
          }
        }
      }
    }
    if (
      subevento.horaInicio &&
      subevento.horaFin &&
      subevento.horaInicio >= subevento.horaFin
    ) {
      errors.horaFin = "La hora final debe ser posterior a la hora de inicio";
    }

    const hayTraslape = subEventos.some((otro, otroIndex) => {
      if (
        otroIndex === index ||
        otro.fecha !== subevento.fecha ||
        otro.idRecinto !== subevento.idRecinto ||
        !otro.horaInicio ||
        !otro.horaFin ||
        !subevento.horaInicio ||
        !subevento.horaFin
      ) {
        return false;
      }

      return (
        subevento.horaInicio < otro.horaFin &&
        otro.horaInicio < subevento.horaFin
      );
    });

    if (hayTraslape) {
      errors.horaInicio =
        "Ese horario ya está ocupado para este recinto y fecha.";
    }

    return errors;
  });
}

export function SolicitudEvento() {
  const navigate = useNavigate();
  const [form, setForm] = useState<FormularioSolicitudData>({
    nombre: "",
    idAlcance: "",
    justificacion: "",
    descripcion: "",
    rutaPoster: null,
    subEventos: [crearSubevento()],
    hayFechaUrgente: false,
  });

  const [touched, setTouched] = useState<CamposTocados>({});
  const [subeventTouched, setSubeventTouched] = useState<
    CamposSubeventoTocados[]
  >([{}]);

  const [modal, setModal] = useState<"confirmacion" | "error" | "exito" | null>(
    null,
  );

  const [mensajeError, setMensajeError] = useState("");
  const [enviandoSolicitud, setEnviandoSolicitud] = useState(false);
  const [posterValidationError, setPosterValidationError] = useState("");
  const [posterResetKey, setPosterResetKey] = useState(0);
  const posterValidationRequest = useRef(0);
  const [modalUrgente, setModalUrgente] = useState(false);
  const [motivoUrgente, setMotivoUrgente] = useState("");
  const [estadoVerificacion, setEstadoVerificacion] = useState<
    "cargando" | "verificado" | "requerida" | "error"
  >("cargando");
  const [errorVerificacion, setErrorVerificacion] = useState("");
  const [aforoPorRecinto, setAforoPorRecinto] = useState<
    Record<number, number>
  >(AFORO_FALLBACK_POR_RECINTO);
  const errors = validarFormulario(form);
  if (form.rutaPoster && posterValidationError) {
    errors.rutaPoster = posterValidationError;
  }
  const subeventErrors = validarSubeventos(form.subEventos, aforoPorRecinto);

  const hayFechaUrgente = form.subEventos.some((subevento) => {
    const dias = diferenciaFechas(subevento.fecha);
    return dias !== null && dias >= 0 && dias <= 7;
  });

  useEffect(() => {
    let activo = true;
    apiRequest<Recinto[]>("espacios/disponibles")
      .then((espacios) => {
        if (!activo || !Array.isArray(espacios) || espacios.length === 0)
          return;
        const mapa: Record<number, number> = { ...AFORO_FALLBACK_POR_RECINTO };
        for (const esp of espacios) {
          mapa[esp.idRecinto] = esp.aforo;
        }
        setAforoPorRecinto(mapa);
      })
      .catch(() => {});
    return () => {
      activo = false;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const verificarCuenta = async () => {
      if (!localStorage.getItem("token")) {
        setErrorVerificacion("No hay una sesión iniciada.");
        setEstadoVerificacion("error");
        return;
      }

      const usuarioRaw = localStorage.getItem("usuario");
      const usuario = usuarioRaw ? JSON.parse(usuarioRaw) : {};
      const tipoCuenta = String(usuario.tipoCuenta ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

      if (
        tipoCuenta.includes("subdireccion") ||
        tipoCuenta.includes("administrador") ||
        tipoCuenta.includes("admin") ||
        Boolean(usuario.esJefeAcademia)
      ) {
        setEstadoVerificacion("verificado");
        return;
      }

      try {
        const perfil = await apiRequest<EstadoPerfilVerificacion>(
          "usuarios/perfil",
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;

        const verificado =
          perfil.cuenta === "Verificado" ||
          Number(perfil.cuenta) === 2 ||
          perfil.verificacionVigente === true;
        setEstadoVerificacion(verificado ? "verificado" : "requerida");
      } catch (error) {
        if (controller.signal.aborted) return;
        setErrorVerificacion(
          error instanceof Error
            ? error.message
            : "No se pudo consultar el estado de verificación.",
        );
        setEstadoVerificacion("error");
      }
    };

    void verificarCuenta();
    return () => controller.abort();
  }, []);

  const updateField = (field: CampoTextoFormulario, value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const updatePoster = async (poster: File | null) => {
    const requestId = ++posterValidationRequest.current;
    setForm((prev) => ({ ...prev, rutaPoster: poster }));

    if (!poster) {
      setPosterValidationError("");
      return;
    }

    const tiposPermitidos = ["image/jpeg", "image/png"];
    const nombreValido = /\.(jpe?g|png)$/i.test(poster.name);
    if (!tiposPermitidos.includes(poster.type) && !nombreValido) {
      setPosterValidationError(
        "El banner debe estar en formato JPG, JPEG o PNG.",
      );
      return;
    }

    setPosterValidationError("Validando las dimensiones del póster...");

    try {
      const imagen = await createImageBitmap(poster);
      const { width, height } = imagen;
      imagen.close();

      if (requestId !== posterValidationRequest.current) return;

      const resolucionMinimaValida = width >= 1280 && height >= 720;
      const relacionAspecto = width / height;
      const es16Novenos = Math.abs(relacionAspecto - 16 / 9) <= 0.02;

      if (!resolucionMinimaValida) {
        setPosterValidationError(
          `El banner debe tener una resolución mínima de 1280 x 720 píxeles. La imagen seleccionada mide ${width} x ${height} píxeles.`,
        );
      } else if (!es16Novenos) {
        setPosterValidationError(
          `El banner debe mantener una relación de aspecto 16:9 (ej. 1280 x 720 o 1920 x 1080). La imagen seleccionada mide ${width} x ${height} píxeles.`,
        );
      } else {
        setPosterValidationError("");
      }
    } catch {
      if (requestId !== posterValidationRequest.current) return;
      setPosterValidationError("No se pudo leer la imagen del póster.");
    }
  };

  const updateSubevento = (
    index: number,
    field: CampoSubevento,
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      subEventos: prev.subEventos.map((subevento, currentIndex) => {
        if (currentIndex !== index) return subevento;

        if (field === "fecha") {
          return {
            ...subevento,
            fecha: value,
          };
        }

        if (field === "horaInicio") {
          return {
            ...subevento,
            horaInicio: value,
            horaFin: "",
          };
        }

        if (field === "idRecinto") {
          const idRecinto = Number(value);
          const aforo = aforoPorRecinto[idRecinto] ?? 0;
          const modalidadInicial = esLaboratorioRecinto(idRecinto)
            ? ModalidadAcceso.QR_GENERAL
            : undefined;
          return {
            ...subevento,
            idRecinto,
            idModalidadAcceso: modalidadInicial,
            cupoMaximo:
              modalidadInicial && permiteCupoConfigurable(modalidadInicial)
                ? aforo || null
                : null,
          };
        }

        if (field === "idModalidadAcceso") {
          const modalidad = Number(value) as ModalidadAcceso;
          const aforo = aforoPorRecinto[subevento.idRecinto] ?? 0;
          return {
            ...subevento,
            idModalidadAcceso: modalidad,
            cupoMaximo:
              modalidad === ModalidadAcceso.QR_MAPA
                ? aforo || 242
                : permiteCupoConfigurable(modalidad)
                  ? aforo || null
                  : null,
          };
        }

        if (field === "cupoMaximo") {
          return {
            ...subevento,
            cupoMaximo: value.trim() === "" ? null : Number(value),
          };
        }

        return { ...subevento, [field]: value };
      }),
    }));
  };

  const markTouched = (field: CampoFormulario) =>
    setTouched((prev) => ({ ...prev, [field]: true }));

  const markSubeventoTouched = (index: number, field: CampoSubevento) => {
    setSubeventTouched((prev) =>
      prev.map((fields, currentIndex) =>
        currentIndex === index ? { ...fields, [field]: true } : fields,
      ),
    );
  };

  const addSubevento = () => {
    setForm((prev) => ({
      ...prev,
      subEventos: [...prev.subEventos, crearSubevento()],
    }));
    setSubeventTouched((prev) => [...prev, {}]);
  };

  const removeSubevento = (index: number) => {
    setForm((prev) => {
      const restantes = prev.subEventos.filter(
        (_, currentIndex) => currentIndex !== index,
      );

      return {
        ...prev,
        subEventos:
          restantes.length === 1
            ? [{ ...restantes[0], nombre: "", descripcion: "" }]
            : restantes,
      };
    });

    setSubeventTouched((prev) => {
      const restantes = prev.filter(
        (_, currentIndex) => currentIndex !== index,
      );

      if (restantes.length === 1) {
        const { nombre: _, descripcion: __, ...resto } = restantes[0];
        return [resto];
      }

      return restantes;
    });
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (estadoVerificacion !== "verificado") {
      setEstadoVerificacion("requerida");
      return;
    }
    setMensajeError("");
    setTouched({
      nombre: true,
      idAlcance: true,
      rutaPoster: true,
      descripcion: true,
      justificacion: true,
    });
    setSubeventTouched(
      form.subEventos.map(() => ({
        nombre: true,
        descripcion: true,
        fecha: true,
        horaInicio: true,
        horaFin: true,
        idRecinto: true,
        idModalidadAcceso: true,
        cupoMaximo: true,
      })),
    );

    const hayErrores =
      Object.keys(errors).length > 0 ||
      subeventErrors.some((errores) => Object.keys(errores).length > 0);

    if (hayErrores) {
      setModal("error");
      return;
    }

    if (hayFechaUrgente && !isSubdireccion && !isJefeAcademia) {
      setModalUrgente(true);
      return;
    }

    setModal("confirmacion");
  };

  const confirmarModal = async () => {
    if (enviandoSolicitud) return;

    if (estadoVerificacion !== "verificado") {
      setEstadoVerificacion("requerida");
      setModal(null);
      return;
    }

    setMensajeError("");
    setEnviandoSolicitud(true);

    try {
      const datos = new FormData();

      datos.append("nombre", form.nombre.trim());
      datos.append("descripcion", form.descripcion.trim());
      datos.append("justificacion", form.justificacion.trim());
      datos.append("idAlcance", form.idAlcance);
      if (motivoUrgente.trim()) {
        datos.append("motivoUrgencia", motivoUrgente.trim());
      }
      datos.append(
        "subeventos",
        JSON.stringify(
          form.subEventos.map((subevento): SubeventoPayload => {
            const modalidad = esLaboratorioRecinto(subevento.idRecinto)
              ? ModalidadAcceso.QR_GENERAL
              : (subevento.idModalidadAcceso ?? ModalidadAcceso.ACCESO_LIBRE);
            const aforo = aforoPorRecinto[subevento.idRecinto] ?? 0;
            return {
              nombre: subevento.nombre.trim() || form.nombre.trim(),
              descripcion:
                subevento.descripcion.trim() || form.descripcion.trim(),
              idRecinto: Number(subevento.idRecinto),
              fecha: subevento.fecha,
              horaInicio: subevento.horaInicio,
              horaFin: subevento.horaFin,
              idModalidadAcceso: modalidad,
              cupoMaximo: normalizarCupoMaximo(
                subevento.cupoMaximo,
                aforo,
                modalidad,
              ),
            };
          }),
        ),
      );

      if (form.rutaPoster) {
        datos.append("poster", form.rutaPoster);
      }

      const token = localStorage.getItem("token");

      const response = await fetch(`${API_BASE_URL}/solicitudes`, {
        method: "POST",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        body: datos,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        setMensajeError(
          typeof data.message === "string"
            ? data.message
            : "No se pudo enviar la solicitud.",
        );
        setModal("error");
        return;
      }

      setForm({
        nombre: "",
        idAlcance: "",
        justificacion: "",
        descripcion: "",
        rutaPoster: null,
        subEventos: [crearSubevento()],
        hayFechaUrgente: false,
      });
      setTouched({});
      setSubeventTouched([{}]);
      posterValidationRequest.current += 1;
      setPosterValidationError("");
      setPosterResetKey((prev) => prev + 1);
      setMotivoUrgente("");
      setMensajeError("");
      setModal("exito");
    } catch {
      setMensajeError(
        "No se pudo conectar con el servidor para enviar la solicitud. Intenta nuevamente.",
      );
      setModal("error");
    } finally {
      setEnviandoSolicitud(false);
    }
  };

  const usuarioRaw = localStorage.getItem("usuario");
  const usuario = usuarioRaw ? JSON.parse(usuarioRaw) : {};
  const tipoCuenta = String(usuario.tipoCuenta ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

  const isSubdireccion = tipoCuenta.includes("subdireccion");
  const isJefeAcademia = Boolean(usuario.esJefeAcademia);

  const pasosTutorial = [
    {
      value: "1",
      label:
        "Llena los datos generales: el nombre de tu evento, su banner, descripción y justificación",
    },
    {
      value: "2",
      label:
        "Continua con el espacio -> fecha -> horario -> modalidad de acceso -> aforo",
    },
    {
      value: "3",
      label:
        "Si lo requieres, puedes agregar más de una fecha. Pero debes de agregar el nombre y descripción a cada actividad",
    },
    {
      value: 4,
      label:
        "Envía tu solicitud. Si la fecha de tu evento se encuentre entre los 7 días posteriores, será catalogado como urgente ",
    },
  ];

  const cerrarModalPrincipal = () => {
    if (enviandoSolicitud) return;
    const fueExito = modal === "exito";
    setModal(null);
    setMotivoUrgente("");
    if (fueExito) {
      navigate("/organizador/mis-eventos");
    }
  };

  return (
    <PageContainer>
      <section className="space-y-6">
        <PageHeader
          title="Solicitud de evento"
          description="Llena el siguiente formulario para hacer una solicitud"
          back={
            isSubdireccion
              ? {
                  to: "/subdireccion/menu-principal",
                  label: "Volver a menú principal",
                }
              : {
                  to: "/organizador/mis-eventos",
                  label: "Volver a mis eventos",
                }
          }
        />
        {estadoVerificacion === "cargando" && (
          <p
            role="status"
            className="rounded-lg bg-gray-50 px-4 py-6 text-gray-600"
          >
            Cargando formulario...
          </p>
        )}
        <div id="contenedorBoxTutorial" className="w-full">
          <details
            id="contenedorBoxTutorial"
            className="rounded-lg border border-secondary bg-white px-4 py-2.5 text-sm"
          >
            <summary className="cursor-pointer font-semibold text-eventos-primary select-none">
              ¿Cómo crear mi evento?
            </summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-gray-700">
              {pasosTutorial.map((paso) => (
                <li key={paso.value}>{paso.label}</li>
              ))}
            </ol>
          </details>
        </div>

        {estadoVerificacion === "verificado" && (
          <form onSubmit={handleSubmit} className="space-y-7">
            <SeccionDatosEvento
              form={form}
              posterResetKey={posterResetKey}
              actualizarCampo={updateField}
              actualizarPoster={updatePoster}
              errores={errors}
              touched={touched}
              esTocado={markTouched}
            />
            <SeccionSubeventos
              subEventos={form.subEventos}
              erroresSubeventos={subeventErrors}
              subeventoTocado={subeventTouched}
              updateSubevento={updateSubevento}
              markSubeventoTouched={markSubeventoTouched}
              addSubevento={addSubevento}
              removeSubevento={removeSubevento}
              mostrarLaboratorios
              hayFechaUrgente={hayFechaUrgente}
            />
            <div className="flex sm:justify-end">
              <Button
                text="Solicitar evento"
                type="submit"
                loading={enviandoSolicitud}
                loadingText="Enviando solicitud..."
                disabled={enviandoSolicitud}
                className="w-full sm:w-auto"
                onClick={
                  tipoCuenta.includes("subdireccion")
                    ? () => {
                        setModal("confirmacion");
                      }
                    : undefined
                }
              />
            </div>
            <Modal
              titulo={
                modal === "error"
                  ? `Error`
                  : modal === "exito"
                    ? `Operación exitosa`
                    : `Confirmar solicitud`
              }
              contenido={
                modal === "error"
                  ? mensajeError ||
                    "Por favor, completa todos los campos obligatorios resaltados para continuar"
                  : modal === "exito"
                    ? `La solicitud se ha procesado exitosamente ${isSubdireccion || isJefeAcademia ? "y fue aprobada automáticamente" : "y será evaluada por Subdirección de Servicios Académicos"}`
                    : "¿Desea enviar la solicitud de este evento?"
              }
              mostrarModal={modal !== null}
              cerrarModal={cerrarModalPrincipal}
            >
              <div className="flex flex-col-reverse justify-end gap-3 sm:flex-row">
                {modal === "error" || modal === "exito" ? (
                  <Button
                    text="Aceptar"
                    onClick={cerrarModalPrincipal}
                    className="w-full sm:w-auto"
                  />
                ) : (
                  <>
                    <Button
                      text="Cancelar"
                      variant="danger"
                      disabled={enviandoSolicitud}
                      onClick={() => {
                        if (enviandoSolicitud) return;
                        setModal(null);
                        setMotivoUrgente("");
                      }}
                      className="w-full sm:w-auto"
                    />
                    <Button
                      text="Aceptar"
                      variant="success"
                      loading={enviandoSolicitud}
                      loadingText="Enviando solicitud..."
                      disabled={enviandoSolicitud}
                      onClick={confirmarModal}
                      className="w-full sm:w-auto"
                    />
                  </>
                )}
              </div>
            </Modal>
            {modalUrgente && !tipoCuenta.includes("subdireccion") && (
              <ModalMotivoUrgente
                mostrar={modalUrgente}
                motivo={motivoUrgente}
                onMotivoChange={setMotivoUrgente}
                cerrar={() => {
                  setModalUrgente(false);
                  setMotivoUrgente("");
                }}
                continuar={() => {
                  setModalUrgente(false);
                  setModal("confirmacion");
                }}
              />
            )}
          </form>
        )}
        <Modal
          titulo={
            estadoVerificacion === "requerida"
              ? "Verificación necesaria"
              : "No se pudo verificar tu cuenta"
          }
          contenido={
            estadoVerificacion === "requerida"
              ? "Necesitas tener tu cuenta verificada para solicitar un evento. Verifica tu identidad para continuar."
              : errorVerificacion
          }
          mostrarModal={
            estadoVerificacion === "requerida" || estadoVerificacion === "error"
          }
          cerrarModal={() => navigate("/perfil")}
        >
          <div className="flex justify-end gap-3">
            <Button
              text="Ir a mi perfil"
              variant="secondary"
              type="button"
              onClick={() => navigate("/perfil")}
            />
            {estadoVerificacion === "requerida" && (
              <Button
                text="Ir a verificación"
                type="button"
                onClick={() => navigate("/verificacion")}
              />
            )}
          </div>
        </Modal>
      </section>
    </PageContainer>
  );
}
