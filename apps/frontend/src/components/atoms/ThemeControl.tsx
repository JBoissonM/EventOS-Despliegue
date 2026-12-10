import { useSyncExternalStore } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { getThemePreference, setThemePreference, subscribeTheme, type ThemePreference } from "../../lib/theme";

export function ThemeControl({ mobile = false }: { mobile?: boolean }) {
  const preference = useSyncExternalStore(subscribeTheme, getThemePreference);
  const Icon = preference !== "light" && preference !== "system" ? Moon : preference === "light" ? Sun : Monitor;

  return (
    <label className={`eventos-theme-control ${mobile ? "eventos-theme-control-mobile" : ""}`}>
      <Icon size={18} aria-hidden="true" />
      {mobile && <span>Tema</span>}
      <select
        aria-label="Tema de apariencia"
        value={preference}
        onChange={(event) => setThemePreference(event.target.value as ThemePreference)}
      >
        <option value="light">Claro</option>
        <option value="dark">Oscuro</option>
        <option value="system">Sistema</option>
        <option value="aurora">Aurora</option>
        <option value="ocean">Océano</option>
      </select>
    </label>
  );
}
