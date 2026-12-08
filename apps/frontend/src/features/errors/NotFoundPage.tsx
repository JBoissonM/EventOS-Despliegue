import { useNavigate } from "react-router";
import { Compass } from "lucide-react";
import { PageContainer } from "../../components/templates/PageContainer";
import { Button } from "../../components/atoms/Button/Button";

function obtenerDestinoInicio(): { ruta: string; etiqueta: string; tieneSesion: boolean } {
  const token = localStorage.getItem("token");
  if (!token) {
    return { ruta: "/cartelera", etiqueta: "Ir a la cartelera", tieneSesion: false };
  }

  let tipoCuenta = "";
  try {
    const usuario = JSON.parse(localStorage.getItem("usuario") || "{}");
    tipoCuenta = String(usuario?.tipoCuenta ?? "");
  } catch {
    tipoCuenta = "";
  }

  const normalizado = tipoCuenta
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

  if (normalizado.includes("admin")) {
    return { ruta: "/menu-admin", etiqueta: "Volver al menú de administración", tieneSesion: true };
  }
  if (normalizado.includes("subdireccion")) {
    return { ruta: "/subdireccion/menu-principal", etiqueta: "Volver al menú principal", tieneSesion: true };
  }
  return { ruta: "/menu-asistente", etiqueta: "Volver al menú principal", tieneSesion: true };
}

export function NotFoundPage() {
  const navigate = useNavigate();
  const destino = obtenerDestinoInicio();

  return (
    <PageContainer>
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center text-center font-merriweather py-12 px-4 space-y-5">
        <div className="rounded-full bg-eventos-primary-light p-4 text-eventos-primary">
          <Compass className="h-12 w-12" aria-hidden="true" />
        </div>

        <span className="inline-block rounded-md border border-eventos-primary/25 bg-eventos-primary-light px-3 py-1 text-xs font-semibold uppercase tracking-wider text-eventos-primary">
          Error 404
        </span>

        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
          Página no encontrada
        </h1>

        <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
          La ruta a la que intentas acceder no existe o fue movida.
          {destino.tieneSesion}
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2 w-full sm:w-auto">
          <Button
            text="Regresar"
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            className="w-full sm:w-auto px-5 py-2.5 rounded-md text-sm"
          />
          <Button
            text={destino.etiqueta}
            type="button"
            variant="primary"
            onClick={() => navigate(destino.ruta, { replace: true })}
            className="w-full sm:w-auto px-6 py-2.5 rounded-md text-sm shadow"
          />
        </div>
      </div>
    </PageContainer>
  );
}

export default NotFoundPage;
