import { useId, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";
import { Menu, X } from "lucide-react";
import logoNavBar from "../../assets/icons/logoNavBar.png";
import { ThemeControl } from "../atoms/ThemeControl";
import { CommandPalette } from "../molecules/CommandPalette";
import {
  getAuthPathWithReturnUrl,
  getEventReturnPath,
  savePendingReturnPath,
} from "../../features/event-details/utils/eventReturnUrl";

const keyboardFocus =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-navbar-focus";

export function MainLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuId = useId();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const enLogin = pathname === "/login";
  const enRegistro = pathname === "/registro";
  const returnPath = getEventReturnPath(pathname);
  const loginLink = getAuthPathWithReturnUrl("/login", returnPath);
  const registroLink = getAuthPathWithReturnUrl("/registro", returnPath);

  return (
    <>
      <header className="sticky top-0 z-40 bg-eventos-primary shadow-sm font-merriweather">
        <nav
          aria-label="Navegación pública"
          className="w-full border-b border-eventos-navbar-divider bg-eventos-primary px-4 py-3 font-merriweather text-eventos-on-primary shadow-md sm:px-6 lg:px-8"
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

            <CommandPalette links={[
              { label: "Cartelera de eventos", to: "/cartelera" },
              ...(!enLogin ? [{ label: "Iniciar sesión", to: loginLink, onSelect: () => savePendingReturnPath(returnPath) }] : []),
              ...(!enRegistro ? [{ label: "Registrarse", to: registroLink, onSelect: () => savePendingReturnPath(returnPath) }] : []),
            ]} />
            <div className="hidden sm:flex items-center gap-1 sm:gap-3">
              <ThemeControl />
              <NavLink
                to="/cartelera"
                className={({ isActive }) =>
                  `inline-flex min-h-10 items-center rounded-md px-3 py-2 font-merriweather text-sm font-semibold text-eventos-on-primary transition-colors hover:bg-eventos-action-hover xl:text-base ${keyboardFocus} ${isActive ? "underline underline-offset-4" : ""}`
                }
              >
                Inicio
              </NavLink>
              {!enLogin && (
                <Link
                  to={loginLink}
                  onClick={() => savePendingReturnPath(returnPath)}
                  className={`inline-flex min-h-10 items-center rounded-md px-3 py-2 font-merriweather text-sm font-semibold text-eventos-on-primary transition-colors hover:bg-eventos-action-hover xl:text-base ${keyboardFocus}`}
                >
                  Iniciar Sesión
                </Link>
              )}
              {!enRegistro && (
                <Link
                  to={registroLink}
                  onClick={() => savePendingReturnPath(returnPath)}
                  className={`inline-flex min-h-10 items-center rounded-md bg-eventos-on-primary px-3 py-2 font-merriweather text-sm font-semibold text-eventos-primary shadow-sm transition-colors hover:bg-eventos-primary-light xl:text-base ${keyboardFocus}`}
                >
                  Registrarse
                </Link>
              )}
            </div>

            <button
              ref={menuButtonRef}
              type="button"
              aria-label={mobileMenuOpen ? "Cerrar menú" : "Abrir menú"}
              aria-expanded={mobileMenuOpen}
              aria-controls={mobileMenuId}
              onClick={() => setMobileMenuOpen((open) => !open)}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-eventos-on-primary transition-colors hover:bg-eventos-action-hover sm:hidden ${keyboardFocus}`}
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
            className={`${mobileMenuOpen ? "block" : "hidden"} mt-3 border-t border-eventos-navbar-divider pt-3 sm:hidden`}
          >
            <div className="flex flex-col gap-1">
              <ThemeControl mobile />
              <NavLink
                to="/cartelera"
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-11 items-center rounded-md px-3 py-2.5 text-base font-semibold text-eventos-navbar-link transition-colors hover:bg-eventos-action-hover hover:text-eventos-on-primary ${keyboardFocus} ${isActive ? "bg-eventos-action-hover" : ""}`
                }
              >
                Inicio
              </NavLink>
              {!enLogin && (
                <Link
                  to={loginLink}
                  onClick={() => {
                    savePendingReturnPath(returnPath);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex min-h-11 items-center rounded-md px-3 py-2.5 text-base font-semibold text-eventos-navbar-link transition-colors hover:bg-eventos-action-hover hover:text-eventos-on-primary ${keyboardFocus}`}
                >
                  Iniciar Sesión
                </Link>
              )}
              {!enRegistro && (
                <Link
                  to={registroLink}
                  onClick={() => {
                    savePendingReturnPath(returnPath);
                    setMobileMenuOpen(false);
                  }}
                  className={`mt-1 flex min-h-11 items-center justify-center rounded-md bg-eventos-on-primary px-3 py-2.5 text-center text-base font-semibold text-eventos-primary shadow-sm transition-colors hover:bg-eventos-primary-light ${keyboardFocus}`}
                >
                  Registrarse
                </Link>
              )}
            </div>
          </div>
        </nav>
      </header>

      <main data-eventos-motion-page="" className="px-4 py-8 sm:px-7">
        <Outlet />
      </main>
    </>
  );
}

export default MainLayout;
