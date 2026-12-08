import { useState, useEffect, useCallback, useRef } from "react";
import { useParams, useNavigate } from "react-router";
import { Clock, CheckCircle2, FileText, AlertCircle } from "lucide-react";
import { PageContainer } from "../../components/templates/PageContainer";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { Button } from "../../components/atoms/Button/Button";
import { Modal } from "../../components/molecules/Modal";
import { API_BASE_URL } from "../../lib/apiClient";
import type { SolicitudVerificacionItem } from "@eventos/shared";

function formatearFechaSolicitud(fechaStr?: string | Date | null): string {
  if (!fechaStr) return "-";
  if (typeof fechaStr === "string" && fechaStr.includes("T")) {
    const soloFecha = fechaStr.split("T")[0];
    const partes = soloFecha.split("-");
    if (partes.length === 3) {
      const [anio, mes, dia] = partes;
      return `${dia.padStart(2, "0")}/${mes.padStart(2, "0")}/${anio.slice(-2)}`;
    }
  }
  if (typeof fechaStr === "string" && /^\d{4}-\d{2}-\d{2}$/.test(fechaStr)) {
    const partes = fechaStr.split("-");
    const [anio, mes, dia] = partes;
    return `${dia.padStart(2, "0")}/${mes.padStart(2, "0")}/${anio.slice(-2)}`;
  }
  const d = new Date(fechaStr);
  if (isNaN(d.getTime())) return String(fechaStr);
  const dia = String(d.getDate()).padStart(2, "0");
  const mes = String(d.getMonth() + 1).padStart(2, "0");
  const anio = String(d.getFullYear()).slice(-2);
  return `${dia}/${mes}/${anio}`;
}

export function DetalleVerificacion() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [solicitud, setSolicitud] = useState<SolicitudVerificacionItem | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [procesando, setProcesando] = useState(false);
  const [mostrarModalRechazar, setMostrarModalRechazar] = useState(false);
  const [mostrarModalAprobar, setMostrarModalAprobar] = useState(false);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [detalleRechazo, setDetalleRechazo] = useState("");
  const [errorRechazo, setErrorRechazo] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);
  const [archivoBlobUrl, setArchivoBlobUrl] = useState<string | null>(null);
  const [archivoMime, setArchivoMime] = useState<string | null>(null);
  const redirectTimeoutRef = useRef<number | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (redirectTimeoutRef.current !== null) {
        window.clearTimeout(redirectTimeoutRef.current);
      }
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
    setArchivoBlobUrl(null);
    setArchivoMime(null);

    const archivo = solicitud?.archivo;
    if (!archivo || archivo.startsWith("data:") || archivo.startsWith("blob:")) {
      return;
    }

    const controller = new AbortController();
    (async () => {
      try {
        const res = await fetch(archivo, { signal: controller.signal });
        if (!res.ok) return;
        const blob = await res.blob();
        if (controller.signal.aborted) return;
        const mime = (res.headers.get("Content-Type") || blob.type || "")
          .split(";")[0]
          .trim()
          .toLowerCase();
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        if (mime) setArchivoMime(mime);
        setArchivoBlobUrl(url);
      } catch {
        // Si el bucket no expone CORS para fetch, se usa solicitud.archivo directamente
      }
    })();

    return () => controller.abort();
  }, [solicitud?.archivo]);

  const getToken = () => {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
    return usuario.token || localStorage.getItem("token") || "";
  };

  const cargarDetalle = useCallback(async () => {
    if (!id) return;
    setCargando(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE_URL}/usuarios/verificaciones/${id}`, {
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getToken()}`,
        },
      });

      if (!res.ok) {
        throw new Error("No se pudo cargar la información de la solicitud.");
      }

      const data = await res.json();
      setSolicitud(data);
    } catch (err: any) {
      setError(err.message || "Error al conectar con el servidor.");
    } finally {
      setCargando(false);
    }
  }, [id]);

  useEffect(() => {
    cargarDetalle();
  }, [cargarDetalle]);

  const handleConfirmarAprobar = async () => {
    if (!solicitud) return;
    setProcesando(true);
    setError(null);
    try {
      const res = await fetch(
        `${API_BASE_URL}/usuarios/verificaciones/${solicitud.idVerificacion}/aprobar`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
        }
      );

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.message || "Error al aprobar la verificación.");
      }

      setMensajeExito("¡Usuario verificado con éxito!");
      setMostrarModalAprobar(false);
      setSolicitud((prev) => (prev ? { ...prev, estado: "Verificado" } : null));

      redirectTimeoutRef.current = window.setTimeout(() => {
        navigate("/subdireccion/verificaciones");
      }, 1500);
    } catch (err: any) {
      setError(err.message || "No se pudo aprobar la verificación.");
      setMostrarModalAprobar(false);
    } finally {
      setProcesando(false);
    }
  };

  const handleConfirmarRechazo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!solicitud) return;
    setErrorRechazo(null);

    if (!motivoRechazo) {
      setErrorRechazo("Por favor selecciona un motivo de rechazo.");
      return;
    }

    if (motivoRechazo === "Otro motivo" && !detalleRechazo.trim()) {
      setErrorRechazo("Debes escribir el detalle u observaciones adicionales cuando seleccionas Otro motivo.");
      return;
    }

    setProcesando(true);
    try {
      const payload = {
        motivo: motivoRechazo,
        detalle: detalleRechazo.trim() || null,
      };

      const res = await fetch(
        `${API_BASE_URL}/usuarios/verificaciones/${solicitud.idVerificacion}/rechazar`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${getToken()}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await res.json();

      if (!res.ok) {
        throw new Error(result.message || "Error al rechazar la solicitud.");
      }

      setMensajeExito("Solicitud de verificación rechazada correctamente.");
      setMostrarModalRechazar(false);

      redirectTimeoutRef.current = window.setTimeout(() => {
        navigate("/subdireccion/verificaciones");
      }, 1500);
    } catch (err: any) {
      setErrorRechazo(err.message || "Error al procesar el rechazo.");
    } finally {
      setProcesando(false);
    }
  };

  if (cargando) {
    return (
      <PageContainer>
        <div className="flex min-h-100 items-center justify-center font-merriweather text-gray-600 gap-3">
          <Clock className="w-6 h-6 animate-spin text-[#5F1B36]" />
          <span>Cargando datos de la verificación...</span>
        </div>
      </PageContainer>
    );
  }

  if (error || !solicitud) {
    return (
      <PageContainer>
        <div className="space-y-4 font-merriweather">
          <PageHeader
            title="Verificación de usuario"
            description="Consulta el detalle y documento probatorio de la solicitud seleccionada"
            back={{ to: "/subdireccion/verificaciones", label: "Volver a solicitudes" }}
          />
          <div className="bg-red-50 border border-red-200 text-red-700 p-6 rounded-xl">
            <p className="font-semibold text-lg">Error al cargar la solicitud</p>
            <p className="text-sm mt-1">{error || "No se encontró la solicitud de verificación especificada."}</p>
          </div>
        </div>
      </PageContainer>
    );
  }

  const esPendiente = solicitud.estado === "Pendiente";
  const urlDocumento = archivoBlobUrl || solicitud.archivo || null;
  const archivoEsImagen = (() => {
    if (archivoMime) {
      return archivoMime.startsWith("image/");
    }
    const archivo = solicitud.archivo;
    if (!archivo) return false;
    if (/^data:image\//i.test(archivo)) return true;
    try {
      const ruta = new URL(archivo, window.location.origin).pathname;
      return /\.(jpe?g|png|webp)$/i.test(ruta);
    } catch {
      return /\.(jpe?g|png|webp)(\?|$)/i.test(archivo);
    }
  })();

  const renderDatoEspecifico = () => {
    const rol = (solicitud.perfilSolicita || "").toLowerCase();
    if (rol.includes("estudiante")) {
      return (
        <p>
          <span className="font-bold">Número de boleta:</span>{" "}
          <span>{solicitud.numeroBoleta || solicitud.informacionAdicional || "-"}</span>
        </p>
      );
    }
    if (rol.includes("docente") || rol.includes("profesor")) {
      return (
        <p>
          <span className="font-bold">Número de empleado:</span>{" "}
          <span>{solicitud.informacionAdicional || solicitud.numeroBoleta || "-"}</span>
        </p>
      );
    }
    if (rol.includes("empresa")) {
      return (
        <p>
          <span className="font-bold">Nombre de empresa o dependencia:</span>{" "}
          <span>{solicitud.informacionAdicional || "-"}</span>
        </p>
      );
    }
    return (
      <p>
        <span className="font-bold">Información adicional:</span>{" "}
        <span>{solicitud.informacionAdicional || "Identificación oficial"}</span>
      </p>
    );
  };

  return (
    <PageContainer>
      <section className="space-y-6 font-merriweather pb-10">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex-1">
            <PageHeader
              title="Verificación de usuario"
              description="Evalúa los datos y el documento probatorio para validar la cuenta"
              back={{ to: "/subdireccion/verificaciones", label: "Volver a solicitudes" }}
            />
          </div>

          <div className="pt-2 sm:pt-4">
            {esPendiente ? (
              <span className="inline-flex items-center justify-center px-3 py-1 text-xs sm:text-[14px] font-semibold rounded-md border bg-[#fff7d6] text-amber-800 border-[#fce5a8] font-merriweather">
                Pendiente
              </span>
            ) : (
              <span className="inline-flex items-center justify-center px-3 py-1 text-xs sm:text-[14px] font-semibold rounded-md border bg-green-50 text-green-700 border-green-200 font-merriweather">
                Verificado
              </span>
            )}
          </div>
        </div>

        {mensajeExito && (
          <div className="bg-green-50 border border-green-200 text-green-800 p-4 rounded-lg flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-green-600 shrink-0" />
            <span className="font-semibold">{mensajeExito}</span>
          </div>
        )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start pt-2">
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <h2 className="font-merriweather font-bold text-xl text-gray-900">
              Datos del solicitante
            </h2>

            <div className="space-y-2.5 font-merriweather text-[18px] text-gray-800">
              <p>
                <span className="font-bold">Fecha de solicitud:</span>{" "}
                <span>{formatearFechaSolicitud(solicitud.fechaSolicitud)}</span>
              </p>

              <p>
                <span className="font-bold">Perfil que solicita:</span>{" "}
                <span>{solicitud.perfilSolicita}</span>
              </p>

              <p>
                <span className="font-bold">Nombre:</span>{" "}
                <span>{solicitud.nombre}</span>
              </p>

              <p>
                <span className="font-bold">Correo:</span>{" "}
                <span>{solicitud.correo}</span>
              </p>

              {renderDatoEspecifico()}
            </div>
          </div>

          <div className="flex items-center gap-4 pt-2">
            <button
              type="button"
              onClick={() => setMostrarModalAprobar(true)}
              disabled={procesando || !esPendiente}
              className="rounded-md bg-[#2D6A28] hover:bg-[#255721] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 font-merriweather"
            >
              Verificar usuario
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorRechazo(null);
                setMotivoRechazo("");
                setDetalleRechazo("");
                setMostrarModalRechazar(true);
              }}
              disabled={procesando || !esPendiente}
              className="rounded-md bg-[#9A2633] hover:bg-[#801f2a] px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors cursor-pointer disabled:opacity-50 font-merriweather"
            >
              Rechazar
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 w-full space-y-2">
          <div className="flex items-center justify-end gap-2">
            {solicitud.archivo && !solicitud.archivo.startsWith("data:") && (
              <a
                href={archivoBlobUrl || solicitud.archivo}
                target="_blank"
                rel="noopener noreferrer"
                className="rounded-md border border-gray-300 bg-white hover:bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm transition-colors font-merriweather"
              >
                Abrir en nueva pestaña
              </a>
            )}
            <button
              type="button"
              onClick={cargarDetalle}
              disabled={cargando || procesando}
              className="rounded-md border border-gray-300 bg-white hover:bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-sm transition-colors cursor-pointer disabled:opacity-50 font-merriweather"
            >
              Recargar documento
            </button>
          </div>

          <div className="w-full min-h-130 bg-eventos-divider rounded-2xl border border-gray-300 shadow-inner flex flex-col justify-center items-center overflow-hidden">
            {urlDocumento ? (
              archivoEsImagen ? (
                <img
                  src={urlDocumento}
                  alt="Documento probatorio adjunto"
                  className="max-h-130 w-full object-contain bg-white"
                />
              ) : (
                <iframe
                  src={urlDocumento}
                  title="Documento probatorio adjunto"
                  className="w-full h-full min-h-130 border-0 bg-white"
                />
              )
            ) : (
              <div className="flex flex-col items-center justify-center text-gray-500 p-8 text-center space-y-2">
                <FileText className="w-16 h-16 text-gray-400" />
                <p className="font-merriweather font-medium text-base text-gray-700">
                  Documento probatorio adjunto
                </p>
                <p className="text-sm text-gray-500 max-w-xs">
                  No se encontró un documento probatorio legible en esta solicitud.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        titulo="Rechazar verificación de usuario"
        contenido="Indica el motivo por el cual se rechaza la verificación de la cuenta."
        mostrarModal={mostrarModalRechazar}
        cerrarModal={() => {
          if (!procesando) {
            setMostrarModalRechazar(false);
            setErrorRechazo(null);
          }
        }}
      >
        <form onSubmit={handleConfirmarRechazo} className="space-y-4">
          <div className="flex flex-col gap-1">
            <label
              htmlFor="motivoRechazo"
              className="font-merriweather text-sm font-bold text-gray-800"
            >
              Motivo de rechazo <span className="text-eventos-error">*</span>
            </label>
            <select
              id="motivoRechazo"
              value={motivoRechazo}
              onChange={(e) => {
                setMotivoRechazo(e.target.value);
                if (errorRechazo) setErrorRechazo(null);
              }}
              className="w-full rounded-md border border-gray-400 bg-white p-2.5 text-sm font-merriweather text-gray-900 focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
            >
              <option value="" disabled>
                Selecciona un motivo...
              </option>
              <option value="Documento probatorio ilegible o incompleto">
                Documento probatorio ilegible o incompleto
              </option>
              <option value="Credencial/Comprobante no vigente">
                Credencial/Comprobante no vigente
              </option>
              <option value="Numero de boleta no coincide con el documento">
                Número de boleta no coincide con el documento
              </option>
              <option value="El archivo adjunto no corresponde a un documento oficial">
                El archivo adjunto no corresponde a un documento oficial
              </option>
              <option value="Otro motivo">Otro motivo</option>
            </select>
          </div>

          {motivoRechazo === "Otro motivo" && (
            <div className="flex flex-col gap-1">
              <label
                htmlFor="detalleRechazo"
                className="font-merriweather text-sm font-bold text-gray-800"
              >
                Detalle u observaciones adicionales <span className="text-eventos-error">*</span>
              </label>
              <textarea
                id="detalleRechazo"
                rows={4}
                value={detalleRechazo}
                onChange={(e) => {
                  setDetalleRechazo(e.target.value);
                  if (errorRechazo) setErrorRechazo(null);
                }}
                placeholder="Escribe las razones específicas del rechazo..."
                className="w-full rounded-md border border-gray-400 bg-white p-2.5 text-sm font-merriweather text-gray-900 focus:border-secondary focus:outline-none focus:ring-1 focus:ring-secondary"
              />
            </div>
          )}

          {errorRechazo && (
            <div className="flex items-center gap-2 text-sm font-merriweather text-eventos-error bg-red-50 p-2.5 rounded border border-red-200">
              <AlertCircle size={16} />
              <span>{errorRechazo}</span>
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4">
            <Button
              text="Cancelar"
              type="button"
              variant="primary"
              className="px-5 py-2"
              disabled={procesando}
              onClick={() => {
                setMostrarModalRechazar(false);
                setErrorRechazo(null);
              }}
            />
            <Button
              text="Confirmar rechazo"
              type="submit"
              variant="primary"
              className="px-5 py-2"
              loading={procesando}
              loadingText="Rechazando..."
            />
          </div>
        </form>
      </Modal>

      <Modal
        titulo="Confirmar verificación"
        contenido={`¿Deseas aprobar la verificación para ${solicitud.nombre} con el perfil de ${solicitud.perfilSolicita}?`}
        mostrarModal={mostrarModalAprobar}
        cerrarModal={() => {
          if (!procesando) setMostrarModalAprobar(false);
        }}
      >
        <div className="flex justify-end gap-3 pt-4">
          <Button
            text="Cancelar"
            type="button"
            variant="outline"
            className="px-5 py-2"
            disabled={procesando}
            onClick={() => setMostrarModalAprobar(false)}
          />
          <Button
            text="Aprobar usuario"
            type="button"
            variant="success"
            className="bg-[#2D6A28] hover:bg-[#255721] text-white px-5 py-2"
            loading={procesando}
            loadingText="Aprobando..."
            onClick={handleConfirmarAprobar}
          />
        </div>
      </Modal>
      </section>
    </PageContainer>
  );
}

export default DetalleVerificacion;