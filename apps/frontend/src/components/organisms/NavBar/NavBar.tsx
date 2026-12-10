import { useEffect, useId, useRef, useState } from "react";
import { Link, NavLink } from "react-router";
import { CircleUserRound, Menu, X } from "lucide-react";
import { apiRequest } from "../../../lib/apiClient";
import logoNavBar from "../../../assets/icons/logoNavBar.png";
import { ThemeControl } from "../../atoms/ThemeControl";
import { CommandPalette } from "../../molecules/CommandPalette";

interface NavbarProps {
  userRole: "asistente" | "subdireccion" | "admin";
  userId: number;
}

interface LogisticsNavigationState {
  userId: number;
  token: string;
  hasAssignments: boolean;
}

const linksByRole = {
  asistente: [
    { label: "Menú principal", to: "/menu-asistente" },
    { label: "Cartelera de eventos", to: "/asistente/cartelera" },
    { label: "Mis boletos", to: "/asistente/boletos" },
    { label: "Mis eventos", to: "/organizador/mis-eventos" },
    { label: "Control de acceso", to: "/panel-eventos-asignados" },
  ],
  admin: [
    { label: "Menú", to: "/menu-admin" },
    { label: "Bitácora de movimientos", to: "/admin/bitacora" },
    { label: "Jefes de departamento", to: "/admin/jefe-departamento" },
    { label: "Gestión de espacios físicos", to: "/gestion-espacios" },
    { label: "Gestión de usuarios", to: "/admin/gestion-usuarios" },
  ],
  subdireccion: [
    { label: "Menú", to: "/subdireccion/menu-principal" },
    { label: "Mis eventos", to: "/organizador/mis-eventos" },
    { label: "Solicitudes aprobadas", to: "/subdireccion/solicitudes-aprobadas" },
    { label: "Solicitudes pendientes", to: "/subdireccion/lista-solicitudes" },
    { label: "Verificación de cuentas", to: "/subdireccion/verificaciones" },
  ],
} satisfies Record<NavbarProps["userRole"], { label: string; to: string }[]>;

const keyboardFocus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-navbar-focus";


export function Navbar({ userRole, userId }: NavbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  const token = localStorage.getItem("token");

  const [logisticsNavigation, setLogisticsNavigation] =
    useState<LogisticsNavigationState | null>(null);

  useEffect(() => {
    setLogisticsNavigation(null);

    if (userRole !== "asistente" || !token) {
      return;
    }

    const controller = new AbortController();
    let lastRequestAt = 0;
    let isLoading = false;

    const loadAssignments = async () => {
      if (controller.signal.aborted || isLoading) return;

      if (localStorage.getItem("token") !== token) return;

      isLoading = true;
      lastRequestAt = Date.now();

      try {
        const data = await apiRequest<unknown>("logistica/mis-eventos", {
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (
          controller.signal.aborted ||
          localStorage.getItem("token") !== token
        ) {
          return;
        }

        setLogisticsNavigation({
          userId,
          token,
          hasAssignments: Array.isArray(data) && data.length > 0,
        });
      } catch {
        if (
          !controller.signal.aborted &&
          localStorage.getItem("token") === token
        ) {
          setLogisticsNavigation(null);
        }
      } finally {
        isLoading = false;
      }
    };

    const refreshIfDue = () => {
      if (
        document.visibilityState === "visible" &&
        Date.now() - lastRequestAt >= 60000
      ) {
        void loadAssignments();
      }
    };

    void loadAssignments();

    window.addEventListener("focus", refreshIfDue);
    document.addEventListener("visibilitychange", refreshIfDue);

    return () => {
      controller.abort();
      window.removeEventListener("focus", refreshIfDue);
      document.removeEventListener("visibilitychange", refreshIfDue);
    };
  }, [userRole, userId, token]);

  const hasLogisticsAssignments =
    userRole === "asistente" &&
    logisticsNavigation !== null &&
    logisticsNavigation.userId === userId &&
    logisticsNavigation.token === token &&
    logisticsNavigation.hasAssignments;

  const navLinks = (linksByRole[userRole] ?? []).filter(
    (link) =>
      link.to !== "/panel-eventos-asignados" ||
      hasLogisticsAssignments,
  );

  return (
    <nav
      aria-label="Navegación principal"
      className="sticky top-0 z-40 w-full border-b border-eventos-navbar-divider bg-eventos-primary px-4 py-3 font-merriweather text-eventos-on-primary shadow-md sm:px-6 xl:px-8 xl:py-4"
      onKeyDown={(event) => {
        if (mobileMenuOpen && event.key === "Escape") {
          setMobileMenuOpen(false);
          menuButtonRef.current?.focus();
        }
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="inline-flex shrink-0 select-none items-center gap-2 sm:gap-2.5 text-eventos-brand font-bold tracking-wide text-eventos-on-primary">
          <img
            src={logoNavBar}
            alt=""
            aria-hidden="true"
            className="h-9 w-9 sm:h-10 sm:w-10 xl:h-11 xl:w-11 shrink-0 object-contain drop-shadow-xs"
          />
          <span>Event-Os</span>
        </div>

        <CommandPalette links={[...navLinks, { label: "Mi perfil", to: "/perfil" }]} />
        <div className="hidden items-center gap-2 lg:flex xl:gap-4 2xl:gap-6">
          <div className="flex items-center gap-1 xl:gap-2">
            {navLinks.map((link) => (
              <NavLink
                key={`${link.to}-${link.label}`}
                to={link.to}
                className={({ isActive }) =>
                  `inline-flex min-h-10 items-center rounded-md px-2.5 py-2 text-sm text-eventos-navbar-link transition-colors hover:text-eventos-on-primary hover:underline xl:text-base ${keyboardFocus} ${isActive ? "font-semibold underline underline-offset-4" : ""}`
                }
              >
                {link.label}
              </NavLink>
            ))}
          </div>

          <div className="flex items-center gap-2 border-l border-eventos-navbar-divider pl-3 xl:gap-4">
            <ThemeControl />
            <Link
              to="/perfil"
              aria-label="Perfil de usuario"
              className={`inline-flex h-11 w-11 items-center justify-center rounded-md text-eventos-navbar-link transition-colors hover:text-eventos-on-primary ${keyboardFocus}`}
            >
              <CircleUserRound size={26} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <button
          ref={menuButtonRef}
          type="button"
          aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={mobileMenuOpen}
          aria-controls={mobileMenuId}
          onClick={() => setMobileMenuOpen((open) => !open)}
          className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-eventos-on-primary transition-colors hover:bg-eventos-action-hover lg:hidden ${keyboardFocus}`}
        >
          {mobileMenuOpen ? (
            <X size={25} aria-hidden="true" />
          ) : (
            <Menu size={25} aria-hidden="true" />
          )}
        </button>
      </div>

      <div
        id={mobileMenuId}
        data-eventos-motion-menu=""
        className={`${mobileMenuOpen ? "block" : "hidden"} mt-3 border-t border-eventos-navbar-divider pt-3 lg:hidden`}
      >
        <div className="flex flex-col gap-1">
          <ThemeControl mobile />
          {navLinks.map((link) => (
            <NavLink
              key={`${link.to}-${link.label}`}
              to={link.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex min-h-11 items-center rounded-md px-3 py-2.5 text-base text-eventos-navbar-link transition-colors hover:bg-eventos-action-hover hover:text-eventos-on-primary ${keyboardFocus} ${isActive ? "bg-eventos-action-hover font-semibold" : ""}`
              }
            >
              {link.label}
            </NavLink>
          ))}
          <Link
            to="/perfil"
            onClick={() => setMobileMenuOpen(false)}
            className={`mt-2 flex min-h-11 items-center gap-2.5 rounded-md border-t border-eventos-navbar-divider px-3 py-2.5 text-base text-eventos-navbar-link transition-colors hover:bg-eventos-action-hover hover:text-eventos-on-primary ${keyboardFocus}`}
          >
            <CircleUserRound size={22} aria-hidden="true" />
            Perfil
          </Link>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;