import { useState } from "react";
import { Link } from "react-router";
import { ArrowLeft, ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { EventScopeBadge } from "../../../components/atoms/Badge/EventScopeBadge";
import { resolverUrlPoster } from "../../../utils/posterUrl";
import type { CatalogEventApi } from "../types/eventCatalog.types";
import { formatCatalogDate, getEventDates } from "../utils/catalogFilters";

export function CatalogShowcase({ events, catalogReturnTo, onOpenDetails }: {
  events: CatalogEventApi[];
  catalogReturnTo: string;
  onOpenDetails: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [failedPoster, setFailedPoster] = useState<string | null>(null);
  const event = events[index % Math.max(1, events.length)];
  if (!event) return null;
  const poster = resolverUrlPoster(event.poster);
  const dates = getEventDates(event);
  const first = dates[0];
  const last = dates[dates.length - 1];
  const date = !first ? "Fecha por confirmar" : first === last ? formatCatalogDate(first) : `${formatCatalogDate(first)} — ${formatCatalogDate(last)}`;
  return (
    <section className="eventos-showcase" aria-label="Eventos en portada">
      <div className="eventos-showcase-copy">
        <span className="eventos-showcase-kicker"><Sparkles size={16} aria-hidden="true" /> Explora ESCOM</span>
        <div className="eventos-showcase-badge"><EventScopeBadge scope={event.idAlcance} /></div>
        <div aria-live="polite" aria-atomic="true">
          <div key={event.idEvento} className="eventos-motion-slide">
            <h2>{event.nombre}</h2>
            <p className="eventos-showcase-date"><CalendarDays size={19} aria-hidden="true" /> {date}</p>
            <p className="eventos-showcase-description">{event.descripcion || "Consulta los detalles y las actividades disponibles."}</p>
          </div>
        </div>
        <Link className="eventos-showcase-cta" to={`/eventos/${event.idEvento}`} state={{ catalogReturnTo }} onClick={onOpenDetails}>Explorar evento <ArrowRight size={19} aria-hidden="true" /></Link>
        {events.length > 1 && <div className="eventos-showcase-controls">
          <button type="button" onClick={() => setIndex((value) => (value + events.length - 1) % events.length)} aria-label="Evento anterior"><ArrowLeft size={20} /></button>
          <span>{index % events.length + 1} / {events.length}</span>
          <button type="button" onClick={() => setIndex((value) => (value + 1) % events.length)} aria-label="Siguiente evento"><ArrowRight size={20} /></button>
        </div>}
      </div>
      <div key={event.idEvento} className="eventos-showcase-art eventos-motion-slide">
        {poster && failedPoster !== poster ? <img src={poster} alt={`Póster de ${event.nombre}`} onError={() => setFailedPoster(poster)} /> : <div className="eventos-showcase-fallback"><CalendarDays size={64} strokeWidth={1} aria-hidden="true" /><span>EventOS</span><small>Descubre algo nuevo</small></div>}
      </div>
    </section>
  );
}
