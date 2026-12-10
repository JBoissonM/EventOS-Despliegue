import { useEffect, useState } from "react";
import { CalendarPlus, Clock3 } from "lucide-react";

export interface TicketScheduleData {
  id: number;
  title: string;
  venue: string;
  date: string;
  start: string;
  end: string;
}

function parseSchedule(data: TicketScheduleData) {
  const date = /^(\d{4}-\d{2}-\d{2})(?:$|T| )/.exec(data.date)?.[1];
  const start = /^(\d{2}:\d{2})(?::\d{2})?$/.exec(data.start)?.[1];
  const end = /^(\d{2}:\d{2})(?::\d{2})?$/.exec(data.end)?.[1];
  if (!date || !start || !end || Number(date.slice(0, 4)) < 2023) return null;
  const check = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(check.getTime()) || check.toISOString().slice(0, 10) !== date) return null;
  const validTime = (time: string) => Number(time.slice(0, 2)) < 24 && Number(time.slice(3)) < 60;
  if (!validTime(start) || !validTime(end)) return null;
  const starts = new Date(`${date}T${start}:00-06:00`);
  const ends = new Date(`${date}T${end}:00-06:00`);
  if (ends <= starts) return null;
  return { starts, ends };
}

const icsDate = (value: Date) => value.toISOString().replace(/[-:]|\.\d{3}/g, "");
const escapeIcs = (value: string) => value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n").replace(/,/g, "\\,").replace(/;/g, "\\;");

function foldLine(value: string) {
  const encoder = new TextEncoder();
  const lines: string[] = [];
  let line = "";
  let bytes = 0;
  for (const char of value) {
    const length = encoder.encode(char).length;
    if (bytes + length > 75) { lines.push(line); line = " "; bytes = 1; }
    line += char;
    bytes += length;
  }
  lines.push(line);
  return lines.join("\r\n");
}

function downloadCalendar(data: TicketScheduleData, schedule: NonNullable<ReturnType<typeof parseSchedule>>) {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//EventOS//Calendario//ES", "CALSCALE:GREGORIAN", "BEGIN:VEVENT", `UID:eventos-boleto-${data.id}@eventos.local`, `DTSTAMP:${icsDate(new Date())}`, `DTSTART:${icsDate(schedule.starts)}`, `DTEND:${icsDate(schedule.ends)}`, `SUMMARY:${escapeIcs(data.title)}`, `LOCATION:${escapeIcs(data.venue)}`, "END:VEVENT", "END:VCALENDAR"];
  const blob = new Blob([lines.map(foldLine).join("\r\n") + "\r\n"], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "actividad-eventos.ics";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function TicketSchedule({ data }: { data: TicketScheduleData }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 30000);
    window.addEventListener("focus", update);
    return () => { window.clearInterval(timer); window.removeEventListener("focus", update); };
  }, []);
  const schedule = parseSchedule(data);
  if (!schedule || now >= schedule.ends.getTime()) return null;
  const minutes = Math.max(0, Math.ceil((schedule.starts.getTime() - now) / 60000));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  const rest = minutes % 60;
  const label = minutes === 0 ? "La actividad está en curso" : days > 0 ? `Faltan ${days} d y ${hours} h` : hours > 0 ? `Faltan ${hours} h y ${rest} min` : `Faltan ${rest} min`;
  return (
    <div className="eventos-ticket-schedule">
      <div><Clock3 size={21} aria-hidden="true" /><span><small>Tu próxima actividad</small><strong>{label}</strong></span></div>
      <button type="button" onClick={() => downloadCalendar(data, schedule)}><CalendarPlus size={19} aria-hidden="true" /> Agregar al calendario</button>
    </div>
  );
}
