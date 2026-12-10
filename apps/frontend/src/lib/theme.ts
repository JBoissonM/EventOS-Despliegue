import "../styles/aurora.css";

export type ThemePreference = "light" | "dark" | "system" | "aurora" | "ocean";

const key = "eventos:theme";
const eventName = "eventos:theme-change";
const media = window.matchMedia("(prefers-color-scheme: dark)");
let preference: ThemePreference = readPreference();
let initialized = false;

function readPreference(): ThemePreference {
  try {
    const stored = window.localStorage.getItem(key);
    if (stored === "light" || stored === "dark" || stored === "system" || stored === "aurora" || stored === "ocean") return stored;
  } catch {}
  return "system";
}

function applyTheme() {
  const palette = preference === "aurora" || preference === "ocean" ? preference : null;
  const resolved = preference === "system" ? (media.matches ? "dark" : "light") : preference === "light" ? "light" : "dark";
  if (palette) document.documentElement.dataset.palette = palette;
  else delete document.documentElement.dataset.palette;
  document.documentElement.dataset.theme = resolved;
  document.documentElement.style.colorScheme = resolved;
  window.dispatchEvent(new Event(eventName));
}

export function initializeTheme() {
  if (initialized) return;
  initialized = true;
  applyTheme();
  media.addEventListener("change", () => {
    if (preference === "system") applyTheme();
  });
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      preference = readPreference();
      applyTheme();
    }
  });
}

export function getThemePreference(): ThemePreference {
  return preference;
}

export function setThemePreference(value: ThemePreference) {
  preference = value;
  try {
    window.localStorage.setItem(key, value);
  } catch {}
  applyTheme();
}

export function subscribeTheme(listener: () => void) {
  window.addEventListener(eventName, listener);
  return () => window.removeEventListener(eventName, listener);
}
