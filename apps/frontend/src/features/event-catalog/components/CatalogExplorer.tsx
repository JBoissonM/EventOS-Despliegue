import { useMemo, useState } from "react";
import { Link } from "react-router";
import { CalendarDays, ChevronLeft, ChevronRight, MapPin, Building2 } from "lucide-react";
import type { CatalogEventApi } from "../types/eventCatalog.types";
import { formatCatalogDate, formatCatalogTime } from "../utils/catalogFilters";
import "./catalog-explorer.css";

export type ExplorerMode = "agenda" | "mapa";
export function catalogEntries(events: CatalogEventApi[]) {
  return events.flatMap(event => event.subEventos.flatMap(activity => {
    const date = activity.fecha?.fecha.slice(0, 10);
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
    const parsed = new Date(`${date}T12:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return [];
    return [{ event, activity, date }];
  })).sort((a, b) => a.date.localeCompare(b.date) || (a.activity.fecha?.horaInicio ?? "").localeCompare(b.activity.fecha?.horaInicio ?? "") || a.activity.idSubEvento - b.activity.idSubEvento);
}

type Entry = ReturnType<typeof catalogEntries>[number];
export function monthDays(month: string) {
  const [year, number] = month.split("-").map(Number);
  const start = new Date(Date.UTC(year, number - 1, 1));
  const offset = (start.getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length: Math.ceil((offset + length) / 7) * 7 }, (_, i) => i < offset || i >= offset + length ? null : `${month}-${String(i - offset + 1).padStart(2, "0")}`);
}

const monthLabel = (month: string) => new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T12:00:00Z`));
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function ActivityList({ entries, returnTo, onOpen }: { entries: Entry[]; returnTo: string; onOpen: () => void }) {
  return entries.length ? <div className="explore-list">{entries.map(({ event, activity, date }) => <article className="explore-activity" key={`${event.idEvento}-${activity.idSubEvento}`}>
    <div className="explore-date"><CalendarDays size={18} aria-hidden="true" />{formatCatalogDate(date)}<span>{activity.fecha ? `${formatCatalogTime(activity.fecha.horaInicio)}–${formatCatalogTime(activity.fecha.horaFin)}` : "Horario por confirmar"}</span></div>
    <div className="min-w-0"><p className="explore-muted">{event.nombre}</p><h3 className="font-semibold break-words">{activity.nombre}</h3><p className="explore-muted flex items-center gap-1"><MapPin size={15} aria-hidden="true" />{activity.recinto?.nombre ?? "Espacio por confirmar"}</p></div>
    <Link className="explore-action" to={`/eventos/${event.idEvento}`} state={{ catalogReturnTo: returnTo }} onClick={onOpen}>Ver evento</Link>
  </article>)}</div> : <p className="explore-muted py-4">No hay actividades para esta selección.</p>;
}

export function CatalogExplorer({ events, mode, returnTo, onOpen }: { events: CatalogEventApi[]; mode: ExplorerMode; returnTo: string; onOpen: () => void }) {
  const entries = useMemo(() => catalogEntries(events), [events]);
  const months = useMemo(() => [...new Set(entries.map(e => e.date.slice(0, 7)))], [entries]);
  const [wantedMonth, setMonth] = useState("");
  const [day, setDay] = useState<string | null>(null);
  const [venueId, setVenueId] = useState<number | null>(null);
  const todayDate = today();
  const currentMonth = todayDate.slice(0, 7);
  const month = months.includes(wantedMonth) ? wantedMonth : months.includes(currentMonth) ? currentMonth : months[0] ?? currentMonth;
  const monthIndex = months.indexOf(month);
  const monthEntries = entries.filter(e => e.date.startsWith(month));
  const activeDay = day?.startsWith(month) ? day : null;
  const byDay = new Map<string, number>();
  for (const e of monthEntries) byDay.set(e.date, (byDay.get(e.date) ?? 0) + 1);
  const venues = new Map<number, { name: string; capacity: number; entries: Entry[] }>();
  for (const e of entries) {
    const r = e.activity.recinto;
    if (!r) continue;
    const group = venues.get(r.idRecinto) ?? { name: r.nombre, capacity: r.aforo, entries: [] };
    group.entries.push(e);
    venues.set(r.idRecinto, group);
  }
  const venueGroups = [...venues].sort((a, b) => a[1].name.localeCompare(b[1].name, "es", { numeric: true }));
  const currentVenue = venueId === null ? null : venues.get(venueId) ?? null;
  const switchMonth = (value: string) => { setMonth(value); setDay(null); };
  return <section className="explore-panel" aria-label={mode === "agenda" ? "Agenda de actividades" : "Mapa esquemático de espacios"}>
    {mode === "agenda" ? <>
      <div className="explore-heading"><div><h2>Agenda de actividades</h2><p className="explore-muted">Horario de Ciudad de México · actividades que coinciden con los filtros.</p></div></div>
      <div className="explore-month"><button type="button" aria-label="Mes anterior con actividades" disabled={monthIndex <= 0} onClick={() => switchMonth(months[monthIndex - 1])}><ChevronLeft size={20}/></button><select aria-label="Mes de la agenda" value={month} onChange={e => switchMonth(e.target.value)}>{(months.length ? months : [month]).map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}</select><button type="button" aria-label="Siguiente mes con actividades" disabled={monthIndex < 0 || monthIndex >= months.length - 1} onClick={() => switchMonth(months[monthIndex + 1])}><ChevronRight size={20}/></button></div>
      <div className="explore-calendar">{["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map(d => <span className="explore-weekday" key={d}>{d}</span>)}{monthDays(month).map((d, i) => d ? <button type="button" key={d} aria-label={`${formatCatalogDate(d)}, ${byDay.get(d) ?? 0} actividades`} aria-pressed={activeDay === d} aria-current={todayDate === d ? "date" : undefined} onClick={() => setDay(activeDay === d ? null : d)}><span>{Number(d.slice(-2))}</span>{byDay.has(d) && <small>{byDay.get(d)}</small>}</button> : <span key={`blank-${i}`} aria-hidden="true"/>)}</div>
      <div className="explore-heading"><h3 className="font-semibold">{activeDay ? formatCatalogDate(activeDay) : monthLabel(month)}</h3>{activeDay && <button type="button" className="explore-action" onClick={() => setDay(null)}>Ver todo el mes</button>}</div>
      <ActivityList entries={activeDay ? monthEntries.filter(e => e.date === activeDay) : monthEntries} returnTo={returnTo} onOpen={onOpen}/>
    </> : <>
      <div className="explore-heading"><div><h2>Explora los espacios</h2><p className="explore-muted">Mapa esquemático por recinto. No representa posiciones, distancias ni rutas físicas de ESCOM.</p></div><span className="explore-muted">{venues.size} espacios</span></div>
      <div className="explore-map"><div className="explore-map-center"><Building2 size={26} aria-hidden="true"/><strong>EventOS · Espacios</strong></div><div className="explore-map-grid">{venueGroups.map(([id, group]) => <button type="button" key={id} aria-pressed={venueId === id} onClick={() => setVenueId(venueId === id ? null : id)}><MapPin size={22} aria-hidden="true"/><strong>{group.name}</strong><span>{group.entries.length} actividades</span>{Number.isFinite(group.capacity) && group.capacity > 0 && <small>Aforo del recinto: {group.capacity}</small>}</button>)}</div>{!venueGroups.length && <p className="explore-muted">No hay recintos confirmados.</p>}</div>
      <div className="explore-heading"><h3 className="font-semibold">{currentVenue?.name ?? "Todas las actividades"}</h3>{currentVenue && <button type="button" className="explore-action" onClick={() => setVenueId(null)}>Ver todos los espacios</button>}</div>
      <ActivityList entries={currentVenue?.entries ?? entries} returnTo={returnTo} onOpen={onOpen}/>
    </>}
  </section>;
}
