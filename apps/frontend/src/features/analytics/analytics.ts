export type MetricActivity = {
  idSubEvento: number;
  nombre: string;
  idModalidadAcceso: number;
  cupoEfectivo?: number | null;
  inscritosCount?: number | null;
  ingresadosCount?: number | null;
  recinto?: { nombre: string } | null;
  fecha?: { fecha: string } | null;
};

export type MetricRow = {
  id: number;
  name: string;
  venue: string;
  date: string;
  capacity: number | null;
  enrolled: number | null;
  entered: number | null;
  attendance: number | null;
  demand: number | null;
};

export function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

export function percent(numerator: number | null, denominator: number | null): number | null {
  return numerator === null || denominator === null || denominator === 0 ? null : numerator / denominator * 100;
}

export function toMetricRow(activity: MetricActivity, registered: boolean, qr: boolean): MetricRow {
  const enrolled = registered ? count(activity.inscritosCount) : null;
  const entered = qr ? count(activity.ingresadosCount) : null;
  const capacity = count(activity.cupoEfectivo);
  return {
    id: activity.idSubEvento,
    name: activity.nombre,
    venue: activity.recinto?.nombre ?? "Sin recinto",
    date: activity.fecha?.fecha?.slice(0, 10) ?? "Sin fecha",
    capacity,
    enrolled,
    entered,
    attendance: percent(entered, enrolled),
    demand: percent(enrolled, capacity),
  };
}

export function summarize(rows: MetricRow[]) {
  const knownEnrolled = rows.filter(row => row.enrolled !== null);
  const comparable = rows.filter(row => row.entered !== null && row.enrolled !== null);
  const demandRows = rows.filter(row => row.enrolled !== null && row.capacity !== null && row.capacity > 0);
  const sum = (items: MetricRow[], key: "enrolled" | "entered" | "capacity") => items.reduce((total, row) => total + (row[key] ?? 0), 0);
  return {
    enrolled: knownEnrolled.length ? sum(knownEnrolled, "enrolled") : null,
    entered: comparable.length ? sum(comparable, "entered") : null,
    attendance: percent(comparable.length ? sum(comparable, "entered") : null, comparable.length ? sum(comparable, "enrolled") : null),
    demand: percent(demandRows.length ? sum(demandRows, "enrolled") : null, demandRows.length ? sum(demandRows, "capacity") : null),
    enrolledCoverage: knownEnrolled.length,
    attendanceCoverage: comparable.length,
    demandCoverage: demandRows.length,
  };
}

export type SeatRecord = { asiento?: string; ingresado?: boolean };
export type SeatCell = { row: string; number: number; entered: boolean | null };

export function groupSeats(records: readonly SeatRecord[]) {
  const positions = new Map<string, SeatCell>();
  for (const record of records) {
    const match = /^Fila\s+(.+?),\s*Asiento\s+(\d+)$/i.exec(record.asiento?.trim() ?? "");
    if (!match) continue;
    const row = match[1].trim();
    const number = Number(match[2]);
    if (!row || !Number.isSafeInteger(number) || number < 1) continue;
    const key = JSON.stringify([row, number]);
    const previous = positions.get(key);
    const entered = typeof record.ingresado === "boolean" ? record.ingresado : null;
    positions.set(key, { row, number, entered: previous?.entered === true || entered === true ? true : previous?.entered === false || entered === false ? false : null });
  }
  const grouped = new Map<string, SeatCell[]>();
  for (const cell of positions.values()) {
    const list = grouped.get(cell.row) ?? [];
    list.push(cell);
    grouped.set(cell.row, list);
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "es", { numeric: true }))
    .map(([row, cells]) => ({ row, cells: cells.sort((a, b) => a.number - b.number), entered: cells.filter(cell => cell.entered === true).length, known: cells.filter(cell => cell.entered !== null).length }));
}
