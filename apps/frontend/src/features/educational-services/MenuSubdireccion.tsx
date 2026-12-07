import { useEffect, useState } from "react";
import { ClipboardList, UserCheck } from "lucide-react";
import { SeccionSolicitudesPendientes } from "../../components/organisms/MenuSubdireccion/SeccionSolicitudesPendientes";
import { CardMetricas } from "../../components/molecules/CardMetricas";
import { API_BASE_URL } from "../../lib/apiClient";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { PageContainer } from "../../components/templates/PageContainer";
import { AgendaDiaria } from "../../components/organisms/MenuSubdireccion/SeccionAgendaDiaria";

export function MenuSubdireccion() {
  const [totalSolicitudes, setTotalSolicitudes] = useState<number>(0);
  const [totalCuentas, setTotalCuentas] = useState<number>(0);
  const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
  const nombreUsuario = usuario.nombre || "";

  useEffect(() => {
    const fetchMetricas = async () => {
      const token = localStorage.getItem("token") || "";
      if (!token) return;
      const headers = { Authorization: `Bearer ${token}` };
      try {
        const resSolicitudes = await fetch(
          `${API_BASE_URL}/solicitudes?estado=Pendiente`,
          { headers },
        );
        if (resSolicitudes.ok) {
          const data = await resSolicitudes.json();
          if (Array.isArray(data)) {
            setTotalSolicitudes(data.length);
          }
        }
        const resCuentas = await fetch(
          `${API_BASE_URL}/usuarios/verificaciones/pendientes`,
          { headers },
        );
        if (resCuentas.ok) {
          const data = await resCuentas.json();
          if (Array.isArray(data)) {
            setTotalCuentas(data.length);
          }
        }
      } catch (error) {
        console.error("Error al cargar métricas:", error);
      }
    };
    fetchMetricas();
  }, []);

  return (
    <PageContainer>
      <section className="space-y-10">
        <div className="min-w-0 xl:max-w-lg xl:shrink-0">
          <PageHeader
            title="Menú principal"
            description={`Nos alegra verte por aquí, ${nombreUsuario}`}
          />
        </div>

        <section aria-labelledby="subdireccion-pendientes" className="space-y-4">
          <div className="space-y-1">
            <h2
              id="subdireccion-pendientes"
              className="font-merriweather text-eventos-heading font-bold text-eventos-ink"
            >
              Tus pendientes
            </h2>
            <p className="text-sm sm:text-base text-eventos-muted-text">
              Selecciona una tarjeta para revisar y dictaminar solicitudes o cuentas pendientes.
            </p>
          </div>

          <div
            id="contenedorMetricas"
            className="grid grid-cols-1 gap-5 sm:grid-cols-2"
          >
            <CardMetricas
              titulo="Solicitudes pendientes"
              subtitle="Eventos y modificaciones por dictaminar"
              to="/subdireccion/lista-solicitudes"
              actionLabel="Ir a solicitudes"
              icon={<ClipboardList size={22} />}
            >
              <span className="font-merriweather text-3xl font-bold text-eventos-ink">
                {totalSolicitudes}
              </span>
            </CardMetricas>

            <CardMetricas
              titulo="Cuentas por verificar"
              subtitle="Acreditaciones de identidad en espera"
              to="/subdireccion/verificaciones"
              actionLabel="Ir a verificaciones"
              icon={<UserCheck size={22} />}
            >
              <span className="font-merriweather text-3xl font-bold text-eventos-ink">
                {totalCuentas}
              </span>
            </CardMetricas>
          </div>
        </section>

        <section aria-labelledby="subdireccion-agenda" className="space-y-4">
          <div className="space-y-1">
            <h2
              id="subdireccion-agenda"
              className="font-merriweather text-eventos-heading font-bold text-eventos-ink"
            >
              Agenda del día de hoy
            </h2>
            <p className="text-sm sm:text-base text-eventos-muted-text">
              Actividades aprobadas programadas para hoy en los recintos de ESCOM.
            </p>
          </div>
          <AgendaDiaria />
        </section>

        <section aria-labelledby="subdireccion-recientes" className="space-y-4">
          <div className="space-y-1">
            <h2
              id="subdireccion-recientes"
              className="font-merriweather text-eventos-heading font-bold text-eventos-ink"
            >
              Solicitudes pendientes recientes
            </h2>
            <p className="text-sm sm:text-base text-eventos-muted-text">
              Resumen de las solicitudes recibidas más recientes que requieren revisión.
            </p>
          </div>
          <SeccionSolicitudesPendientes />
        </section>
      </section>
    </PageContainer>
  );
}
