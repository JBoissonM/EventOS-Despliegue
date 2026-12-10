import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ArrowRight, Command, Search, X } from "lucide-react";
import { setThemePreference } from "../../lib/theme";

export interface CommandLink {
  label: string;
  to: string;
  onSelect?: () => void;
}

type CommandItem = { label: string; group: string; action: () => void };

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function CommandPalette({ links }: { links: readonly CommandLink[] }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const navigate = useNavigate();
  const location = useLocation();
  const scanner = location.pathname.startsWith("/escanear-boleto/");

  function openPalette() {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open || document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
    setQuery("");
    dialog.showModal();
    inputRef.current?.focus();
  }

  useEffect(() => {
    dialogRef.current?.close();
  }, [location.key]);

  useEffect(() => {
    if (scanner) return;
    function handleShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k") {
        if (document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]')) return;
        event.preventDefault();
        openPalette();
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [scanner]);

  const commands: CommandItem[] = [
    ...links.map((link) => ({ label: link.label, group: "Navegación", action: () => { link.onSelect?.(); navigate(link.to); } })),
    ...(["light", "dark", "system", "aurora", "ocean"] as const).map((theme) => ({
      label: `Tema ${theme === "light" ? "claro" : theme === "dark" ? "oscuro" : theme === "aurora" ? "Aurora" : theme === "ocean" ? "Océano" : "del sistema"}`,
      group: "Apariencia",
      action: () => setThemePreference(theme),
    })),
  ];
  const matching = commands.filter((item) => normalize(`${item.label} ${item.group}`).includes(normalize(query)));
  const catalog = links.find((link) => link.to === "/cartelera" || link.to === "/asistente/cartelera");
  const results = catalog && query.trim() ? [
    ...matching,
    { label: `Buscar eventos: ${query.trim()}`, group: "Cartelera", action: () => navigate(`${catalog.to}?${new URLSearchParams({ q: query.trim() })}`) },
  ] : matching;

  function execute(item: CommandItem) {
    dialogRef.current?.close();
    item.action();
  }

  if (scanner) return null;

  return (
    <div className="eventos-command-wrapper">
      <button type="button" className="eventos-command-trigger" onClick={openPalette} aria-label="Abrir navegación rápida" title="Navegación rápida (Ctrl + K)">
        <Search size={19} aria-hidden="true" />
        <kbd>Ctrl K</kbd>
      </button>
      <dialog ref={dialogRef} className="eventos-command-dialog" aria-label="Navegación rápida" onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
        <div className="eventos-command-inner">
          <div className="eventos-command-search">
            <Search size={21} aria-hidden="true" />
            <input ref={inputRef} aria-label="Buscar pantalla o acción" placeholder="¿A dónde quieres ir?" value={query} onChange={(event) => setQuery(event.target.value)} maxLength={150} onKeyDown={(event) => {
              if (event.key === "Enter" && results.length) { event.preventDefault(); execute(results[0]); }
              if (event.key === "ArrowDown") { event.preventDefault(); dialogRef.current?.querySelector<HTMLButtonElement>(".eventos-command-result")?.focus(); }
            }} />
            <button type="button" className="eventos-icon-button" aria-label="Cerrar navegación rápida" onClick={() => dialogRef.current?.close()}><X size={21} /></button>
          </div>
          <div className="eventos-command-results" aria-label="Acciones disponibles">
            {results.length === 0 && <p className="eventos-command-empty">No encontramos acciones con esa búsqueda.</p>}
            {results.map((item, index) => (
              <button type="button" className="eventos-command-result" key={`${item.group}-${item.label}-${index}`} onClick={() => execute(item)} onKeyDown={(event) => {
                if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                event.preventDefault();
                const buttons = dialogRef.current?.querySelectorAll<HTMLButtonElement>(".eventos-command-result");
                if (event.key === "ArrowUp" && index === 0) inputRef.current?.focus();
                else buttons?.[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
              }}>
                <Command size={17} aria-hidden="true" />
                <span><strong>{item.label}</strong><small>{item.group}</small></span>
                <ArrowRight size={17} aria-hidden="true" />
              </button>
            ))}
          </div>
          <div className="eventos-command-footer">↑ ↓ Navegar · Enter Abrir · Esc Cerrar</div>
        </div>
      </dialog>
    </div>
  );
}
