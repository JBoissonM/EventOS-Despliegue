export function puedeCancelarAsistencia(
  ticket: { dateIso?: string; startTime: string },
  ahora: number,
): boolean {
  const fecha = ticket.dateIso?.slice(0, 10) ?? "";
  const horaInicio = ticket.startTime.slice(0, 5);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(horaInicio) ||
    !Number.isFinite(ahora)
  ) {
    return false;
  }

  const fechaUtc = new Date(`${fecha}T00:00:00Z`);

  if (
    Number.isNaN(fechaUtc.getTime()) ||
    fechaUtc.toISOString().slice(0, 10) !== fecha
  ) {
    return false;
  }

  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(ahora));

  const parte = (tipo: string) =>
    partes.find((item) => item.type === tipo)?.value ?? "";

  const inicio = `${fecha}T${horaInicio}`;
  const actual = `${parte("year")}-${parte("month")}-${parte("day")}T${parte("hour")}:${parte("minute")}`;

  return inicio > actual;
}
