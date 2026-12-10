import { useId, useMemo, useState } from "react";
import { esModalidadConQr, ModalidadAcceso } from "@eventos/shared";
import { CalendarDays, Users, QrCode, Clock3, MapPin } from "lucide-react";
import { groupSeats, percent, summarize, toMetricRow, type MetricActivity, type MetricRow, type SeatRecord } from "./analytics";
import "./analytics.css";

const integer = new Intl.NumberFormat("es-MX");
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });
const numberText = (value: number | null) => value === null ? "No medido" : integer.format(value);
const percentText = (value: number | null) => value === null ? "No medido" : `${decimal.format(value)} %`;

function Meter({ label, value, tone = "primary" }: { label: string; value: number | null; tone?: "primary" | "secondary" }) {
  return (
    <div className="ev-analytics-meter">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
        <span>{label}</span><strong>{percentText(value)}</strong>
      </div>
      {value !== null && <div className="ev-analytics-track" aria-hidden="true"><div className={`ev-analytics-fill ${tone === "secondary" ? "ev-analytics-fill-secondary" : ""}`} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} /></div>}
    </div>
  );
}

function Metric({ icon: Icon, label, value, note }: { icon: typeof Users; label: string; value: string; note: string }) {
  return <div className="ev-analytics-metric"><Icon size={20} aria-hidden="true" /><p className="text-sm text-eventos-body-text">{label}</p><p className="ev-analytics-value">{value}</p><p className="text-xs text-eventos-muted-text">{note}</p></div>;
}

export function EventAnalytics({ activities }: { activities: readonly MetricActivity[] }) {
  const titleId = useId();
  const filterId = useId();
  const [filter, setFilter] = useState("all");
  const [sort, setSort] = useState("date");
  const rows = useMemo(() => activities.map(activity => {
    const qr = esModalidadConQr(activity.idModalidadAcceso as ModalidadAcceso);
    return toMetricRow(activity, qr || activity.idModalidadAcceso === ModalidadAcceso.REGISTRO_SIMPLE, qr);
  }), [activities]);
  const visible = useMemo(() => {
    const next = rows.filter(row => filter === "all" || (filter === "qr" ? row.entered !== null : row.enrolled !== null));
    const compareMetric = (a: MetricRow, b: MetricRow, key: "demand" | "attendance") => (b[key] ?? -1) - (a[key] ?? -1);
    return next.sort((a, b) => sort === "demand" ? compareMetric(a, b, "demand") : sort === "attendance" ? compareMetric(a, b, "attendance") : a.date.localeCompare(b.date) || a.id - b.id);
  }, [rows, filter, sort]);
  const totals = summarize(visible);
  if (!activities.length) return null;
  return (
    <section aria-labelledby={titleId} className="ev-analytics">
      <div className="ev-analytics-heading">
        <div className="min-w-0 space-y-1"><p className="ev-analytics-kicker"><CalendarDays size={16} aria-hidden="true" /> EventOS Analytics</p><h2 id={titleId} className="text-xl font-bold text-eventos-ink sm:text-2xl">Rendimiento del evento</h2><p className="text-sm text-eventos-body-text">Datos de la consulta actual. Los conteos son por actividad, no personas únicas.</p></div>
        <span className="ev-analytics-pill">{visible.length} de {rows.length} actividades</span>
      </div>
      <div className="ev-analytics-controls">
        <label htmlFor={filterId}>Mostrar<select id={filterId} value={filter} onChange={event => setFilter(event.target.value)}><option value="all">Todas las actividades</option><option value="registered">Con inscripción medida</option><option value="qr">Con ingreso QR medido</option></select></label>
        <label>Ordenar por<select value={sort} onChange={event => setSort(event.target.value)}><option value="date">Fecha de la actividad</option><option value="demand">Mayor demanda</option><option value="attendance">Mayor asistencia QR</option></select></label>
      </div>
      <div className="ev-analytics-metrics">
        <Metric icon={CalendarDays} label="Inscripciones vigentes" value={numberText(totals.enrolled)} note={`${totals.enrolledCoverage}/${visible.length} actividades con datos`} />
        <Metric icon={Users} label="Ingresos validados" value={numberText(totals.entered)} note={`${totals.attendanceCoverage}/${visible.length} actividades comparables`} />
        <Metric icon={QrCode} label="Asistencia QR" value={percentText(totals.attendance)} note="Ingresos / inscripciones QR" />
        <Metric icon={Clock3} label="Demanda del cupo" value={percentText(totals.demand)} note={`Inscritos / cupo efectivo · ${totals.demandCoverage}/${visible.length}`} />
      </div>
      <div className="ev-analytics-list">
        {visible.length === 0 && <p role="status" className="text-sm text-eventos-muted-text">No hay actividades con los datos seleccionados.</p>}
        {visible.map(row => <article key={row.id} className="ev-analytics-activity">
          <div className="space-y-1"><h3 className="font-semibold break-words text-eventos-ink">{row.name}</h3><p className="text-xs text-eventos-muted-text">{row.date} · {row.venue}</p></div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-eventos-body-text"><span>Cupo efectivo: <strong>{numberText(row.capacity)}</strong></span><span>Inscritos: <strong>{numberText(row.enrolled)}</strong></span><span>Ingresos QR: <strong>{numberText(row.entered)}</strong></span></div>
          <Meter label="Demanda del cupo" value={row.demand} />
          <Meter label="Asistencia QR" value={row.attendance} tone="secondary" />
        </article>)}
      </div>
      <p className="text-xs text-eventos-muted-text">Acceso libre y registro simple no proporcionan un conteo de ingreso por QR. Los porcentajes pueden superar el 100 % si el conteo excede el cupo; la barra visual se limita al 100 %. No es una serie histórica.</p>
    </section>
  );
}

export function AccessSeatAnalytics({ records }: { records: readonly SeatRecord[] }) {
  const titleId = useId();
  const [view, setView] = useState<"seats" | "rows">("seats");
  const rows = useMemo(() => groupSeats(records), [records]);
  if (!rows.length) return null;
  const seats = rows.reduce((total, row) => total + row.cells.length, 0);
  const known = rows.reduce((total, row) => total + row.known, 0);
  const entered = rows.reduce((total, row) => total + row.entered, 0);
  return <section className="ev-analytics" aria-labelledby={titleId}>
    <div className="ev-analytics-heading"><div className="space-y-1"><p className="ev-analytics-kicker"><MapPin size={16} aria-hidden="true" /> EventOS Analytics</p><h2 id={titleId} className="text-xl font-bold text-eventos-ink">Ingresos por butaca</h2><p className="text-sm text-eventos-body-text">{entered} ingresos entre {known} butacas con estado conocido · {seats} asignadas en la consulta.</p></div></div>
    <div className="ev-analytics-tabs"><button type="button" aria-pressed={view === "seats"} onClick={() => setView("seats")}>Butacas</button><button type="button" aria-pressed={view === "rows"} onClick={() => setView("rows")}>Calor por fila</button></div>
    <div className="ev-analytics-list">{rows.map(row => <div className="ev-analytics-activity" key={row.row}>
      {view === "rows" ? <Meter label={`Fila ${row.row} · ${row.entered}/${row.known} ingresos conocidos`} value={percent(row.entered, row.known)} tone="secondary" /> : <><p className="text-sm font-semibold text-eventos-ink">Fila {row.row}</p><div className="ev-analytics-seats">{row.cells.map(cell => <span key={cell.number} className="ev-analytics-seat" data-state={cell.entered === true ? "entered" : cell.entered === false ? "pending" : "unknown"} title={`${cell.row}${cell.number}: ${cell.entered === true ? "Ingresado" : cell.entered === false ? "Sin ingreso validado" : "Estado desconocido"}`} aria-label={`${cell.row}${cell.number}, ${cell.entered === true ? "ingresado" : cell.entered === false ? "sin ingreso validado" : "estado desconocido"}`}>{cell.number}<span aria-hidden="true" className="text-[10px]">{cell.entered === true ? "✓" : cell.entered === false ? "○" : "—"}</span></span>)}</div></>}
    </div>)}</div>
    <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-eventos-body-text"><span>✓ Ingresado (verde)</span><span>○ Sin ingreso validado (ámbar)</span><span>— Desconocido (gris)</span></div>
    <p className="text-xs text-eventos-muted-text">Solo muestra butacas asignadas que aparecen en la lista autorizada de logística. Las ausentes no se consideran libres. No reproduce el plano físico ni muestra datos personales.</p>
  </section>;
}
