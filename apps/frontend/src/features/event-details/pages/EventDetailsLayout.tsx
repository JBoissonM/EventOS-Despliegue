import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router";
import { DashboardLayout } from "../../../components/templates/DashboardLayout";
import { MainLayout } from "../../../components/templates/MainLayout";
import {
  ApiError,
  apiRequest,
  esMensajeSesionReemplazada,
  registrarCierreSesionUnica,
  SESSION_REVALIDATION_EVENT,
} from "../../../lib/apiClient";
import type { PerfilAutenticado } from "../../../app/ProtectedRoutes";
import {
  getAuthPathWithReturnUrl,
  getEventReturnPath,
  savePendingReturnPath,
} from "../utils/eventReturnUrl";

type EstadoLayout =
  | { tipo: "verificando" }
  | { tipo: "publico" }
  | { tipo: "sesionReemplazada" }
  | {
  tipo: "autenticado";
  perfil: PerfilAutenticado;
  token: string;
};

const rolesPermitidos = new Set([
  "Administrador",
  "Subdirección",
  "Asistente",
  "Usuario Externo",
  "Usuario Interno",
]);

function esPerfilValido(valor: unknown): valor is PerfilAutenticado {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) {
    return false;
  }

  const perfil = valor as Record<string, unknown>;

  return (
    typeof perfil.idUsuario === "number" &&
    Number.isInteger(perfil.idUsuario) &&
    perfil.idUsuario > 0 &&
    typeof perfil.tipoCuenta === "string" &&
    rolesPermitidos.has(perfil.tipoCuenta)
  );
}

export function EventDetailsLayout() {
  const location = useLocation();
  const token = localStorage.getItem("token");

  const [estado, setEstado] = useState<EstadoLayout>(() =>
    token ? { tipo: "verificando" } : { tipo: "publico" },
  );
  const [revalidacion, setRevalidacion] = useState(0);

  useEffect(() => {
    const solicitarRevalidacion = () => {
      setRevalidacion((actual) => actual + 1);
    };

    const sincronizarEntrePestanas = (evento: StorageEvent) => {
      if (evento.key === "token" || evento.key === null) {
        solicitarRevalidacion();
      }
    };

    window.addEventListener(
      SESSION_REVALIDATION_EVENT,
      solicitarRevalidacion,
    );
    window.addEventListener("storage", sincronizarEntrePestanas);

    return () => {
      window.removeEventListener(
        SESSION_REVALIDATION_EVENT,
        solicitarRevalidacion,
      );
      window.removeEventListener("storage", sincronizarEntrePestanas);
    };
  }, []);

  useEffect(() => {
    if (!token) {
      setEstado({ tipo: "publico" });
      return;
    }

    const controller = new AbortController();

    setEstado((actual) =>
      actual.tipo === "autenticado" && actual.token === token
        ? actual
        : { tipo: "verificando" },
    );

    const validarSesion = async () => {
      try {
        const respuesta = await apiRequest<unknown>("usuarios/perfil", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          signal: controller.signal,
        });

        if (!esPerfilValido(respuesta)) {
          throw new Error("El servidor devolvió un perfil inválido.");
        }

        if (controller.signal.aborted) return;

        if (localStorage.getItem("token") !== token) {
          setEstado({ tipo: "publico" });
          return;
        }

        setEstado({
          tipo: "autenticado",
          perfil: respuesta,
          token,
        });
      } catch (error) {
        if (controller.signal.aborted) return;

        if (
          error instanceof ApiError &&
          (error.status === 401 || error.status === 403)
        ) {
          const reemplazada = esMensajeSesionReemplazada(error.message);
          if (reemplazada) {
            registrarCierreSesionUnica();
          }
          if (localStorage.getItem("token") === token) {
            localStorage.removeItem("token");
            localStorage.removeItem("usuario");
          }
          if (reemplazada) {
            setEstado({ tipo: "sesionReemplazada" });
            return;
          }
        }

        setEstado({ tipo: "publico" });
      }
    };

    void validarSesion();

    return () => controller.abort();
  }, [token, revalidacion]);

  if (
    estado.tipo === "verificando" ||
    (estado.tipo === "autenticado" && estado.token !== token)
  ) {
    return (
      <div
        role="status"
        className="flex min-h-screen items-center justify-center p-6 text-center text-eventos-body-text"
      >
        Verificando sesión...
      </div>
    );
  }

  if (estado.tipo === "sesionReemplazada") {
    const returnPath = getEventReturnPath(location.pathname);
    savePendingReturnPath(returnPath);
    return (
      <Navigate
        to={getAuthPathWithReturnUrl("/login", returnPath)}
        state={{ sesionReemplazada: true }}
        replace
      />
    );
  }

  if (estado.tipo === "autenticado") {
    return <DashboardLayout perfilValidado={estado.perfil} />;
  }

  return <MainLayout />;
}