import type { PointerEvent } from "react";
import { Link } from "react-router";
import { ArrowUpRight, CalendarDays, Clock3, Compass, House, MapPin, Ticket } from "lucide-react";
import type { TicketItem } from "../tickets/pages/MyTicketsPage";
import "./home-experience.css";

const shortcuts = [
  { to: "/asistente/cartelera", title: "Cartelera", subtitle: "Descubre actividades", Icon: Compass },
  { to: "/asistente/cartelera?vista=agenda", title: "Calendario", subtitle: "Organiza tu tiempo", Icon: CalendarDays },
  { to: "/asistente/cartelera?vista=mapa", title: "Espacios", subtitle: "Explora los recintos", Icon: MapPin },
  { to: "/asistente/boletos", title: "Mis boletos", subtitle: "Consulta tus reservas", Icon: Ticket },
];

export function HomeHero({ next, agendaStatus }: { next?: TicketItem; agendaStatus: string }) {
  const ticket = agendaStatus === "success" ? next : undefined;
  const title = ticket ? ticket.subEventName || ticket.eventName : "";
  const description = agendaStatus === "loading" ? "Consultando tu agenda…" : agendaStatus === "error" ? "Consulta tus reservas desde Mis boletos." : "Descubre las actividades próximas en ESCOM.";
  const ticketPath = ticket && ticket.supportsQr !== false ? `/asistente/boletos/${ticket.id}` : "/asistente/boletos";
  return (
    <div className="eh-bento">
      <div className="eh-hero">
        <div className="eh-hero-art" aria-hidden="true"><span/><span/><span/></div>
        <div className="eh-hero-content">
          <p className="eh-eyebrow">EVENTOS · ESCOM</p>
          <h1>Tu espacio universitario</h1>
          {ticket ? (
            <Link className="eh-feature eh-feature-link" to={ticketPath}>
              <div className="eh-feature-copy">
                <p className="eh-feature-label">EN TU AGENDA</p>
                <h2>{title}</h2>
                <div className="eh-meta">
                  <span><CalendarDays size={14} aria-hidden="true"/>{ticket.date}</span>
                  <span><Clock3 size={14} aria-hidden="true"/>{ticket.startTime} – {ticket.endTime}</span>
                </div>
              </div>
              <span className="eh-feature-arrow" aria-hidden="true"><ArrowUpRight size={20}/></span>
            </Link>
          ) : (
            <p className="eh-hero-sub eh-empty-copy">{description}</p>
          )}
        </div>
      </div>
      <nav className="eh-shortcuts" aria-label="Accesos rápidos">
        {shortcuts.map(({to,title,subtitle,Icon}) => (
          <Link key={to} to={to} className={`eh-shortcut ${to === "/asistente/cartelera" || to === "/asistente/boletos" ? "eh-shortcut-repeated" : ""}`}>
            <span className="eh-shortcut-icon"><Icon size={23} aria-hidden="true"/></span>
            <span className="eh-shortcut-text"><strong>{title}</strong><small>{subtitle}</small></span>
            <ArrowUpRight className="eh-shortcut-arrow" size={17} aria-hidden="true"/>
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function HomeSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className="eh-skeleton-grid" aria-hidden="true">
        {[0,1,2].map(n => <div key={n} className="eh-skeleton"><span/><span/><span/><span/></div>)}
      </div>
    </div>
  );
}

export function HomeDock() {
  return (
    <nav className="eh-dock" aria-label="Navegación rápida del menú principal">
      <Link to="/menu-asistente" aria-current="page"><House size={21} aria-hidden="true"/><span>Inicio</span></Link>
      <Link to="/asistente/cartelera"><Compass size={21} aria-hidden="true"/><span>Explorar</span></Link>
      <a href="#eh-mi-agenda"><CalendarDays size={21} aria-hidden="true"/><span>Agenda</span></a>
      <Link to="/asistente/boletos"><Ticket size={21} aria-hidden="true"/><span>Boletos</span></Link>
    </nav>
  );
}

export function updateHomeSpotlight(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse" || !(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLElement>(".eh-grid > article");
  if (!card) return;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--eh-x", `${event.clientX - rect.left}px`);
  card.style.setProperty("--eh-y", `${event.clientY - rect.top}px`);
}
