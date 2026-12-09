import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { API_BASE_URL } from "../../../lib/apiClient";

export function useVerificacion() {
  const navigate = useNavigate();
  const [tipoPerfil, setTipoPerfil] = useState("Estudiante");
  const [formData, setFormData] = useState({
    infoAdicional: "",
    archivo: null as File | null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [solicitudPendiente, setSolicitudPendiente] = useState(false);
  const [solicitudRechazada, setSolicitudRechazada] = useState(false);
  const [motivoRechazo, setMotivoRechazo] = useState<string | null>(null);
  const [yaVerificado, setYaVerificado] = useState(false);
  const [comprobandoEstado, setComprobandoEstado] = useState(true);

  const getToken = () => {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
    return usuario.token || localStorage.getItem("token") || "";
  };

  useEffect(() => {
    const checkEstado = async () => {
      try {
        const response = await fetch(`${API_BASE_URL}/usuarios/perfil`, {
          headers: {
            Authorization: `Bearer ${getToken()}`,
          },
        });
        if (response.ok) {
          const data = await response.json();
          if (data.cuenta === "Verificado" || data.verificacionVigente === true) {
            setYaVerificado(true);
          } else if (data.solicitudPendiente === true || data.estadoSolicitud === "Pendiente") {
            setSolicitudPendiente(true);
          } else if (
            data.estadoSolicitud === "Rechazado" ||
            Boolean(data.motivoRechazoVerificacion)
          ) {
            setSolicitudRechazada(true);
            setMotivoRechazo(data.motivoRechazoVerificacion || null);
          }
        }
      } catch {

      } finally {
        setComprobandoEstado(false);
      }
    };
    checkEstado();
  }, []);

  const handleTipoPerfilChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setTipoPerfil(e.target.value);
    setError("");
    setFormData((prev) => ({ ...prev, infoAdicional: "" }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files && e.target.files[0] ? e.target.files[0] : null;
    if (file) {
      const extensionValida = /\.(pdf|jpe?g|png)$/i.test(file.name);
      const tipoValido =
        file.type === "" ||
        ["application/pdf", "image/jpeg", "image/png"].includes(file.type);
      if (!extensionValida && !tipoValido) {
        setError("Formato no admitido. Sube un archivo PDF, JPG, JPEG o PNG.");
        setFormData((prev) => ({ ...prev, archivo: null }));
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setError("El archivo excede el tamaño máximo de 5 MB.");
        setFormData((prev) => ({ ...prev, archivo: null }));
        return;
      }
      setError("");
    }
    setFormData((prev) => ({ ...prev, archivo: file }));
  };

  const handleInfoAdicionalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData((prev) => ({ ...prev, infoAdicional: e.target.value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!formData.archivo) {
      setError("Por favor adjunta tu documento probatorio (PDF, JPG, JPEG o PNG).");
      return;
    }

    const infoTrimmed = formData.infoAdicional.trim();
    if (tipoPerfil === "Estudiante" && !infoTrimmed) {
      setError("Por favor ingresa tu número de boleta.");
      return;
    }
    if (tipoPerfil === "Profesor" && !infoTrimmed) {
      setError("Por favor ingresa tu número de empleado.");
      return;
    }
    if (tipoPerfil === "Empresa" && !infoTrimmed) {
      setError("Por favor ingresa el nombre de la empresa o dependencia.");
      return;
    }

    setLoading(true);
    try {
      const data = new FormData();
      data.append("tipoPerfil", tipoPerfil);
      data.append("informacionAdicional", formData.infoAdicional);
      data.append("documentoPDF", formData.archivo);

      const response = await fetch(`${API_BASE_URL}/usuarios/verificar`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${getToken()}`,
        },
        body: data,
      });

      if (response.status === 413) {
        throw new Error("El archivo excede el tamaño máximo de 5 MB.");
      }

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Error al enviar la solicitud de verificación.");
      }

      navigate("/perfil");
    } catch (err: any) {
      setError(err.message || "Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  };

  const handleVolverAlPerfil = () => {
    navigate("/perfil");
  };

  const handleVolverAVerificar = () => {
    setSolicitudRechazada(false);
    setError("");
  };

  return {
    tipoPerfil,
    formData,
    loading,
    error,
    solicitudPendiente,
    solicitudRechazada,
    motivoRechazo,
    yaVerificado,
    comprobandoEstado,
    handleTipoPerfilChange,
    handleFileChange,
    handleInfoAdicionalChange,
    handleSubmit,
    handleVolverAlPerfil,
    handleVolverAVerificar,
  };
}