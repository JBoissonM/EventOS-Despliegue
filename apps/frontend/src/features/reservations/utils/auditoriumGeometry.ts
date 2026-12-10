import type { SeatMapItem } from "../components/organisms/SeatMap";
import type { SeatStatus } from "../components/atoms/Seat";

export function getSeatStatus(seat: SeatMapItem, selectedId: number | null): SeatStatus {
  return selectedId === seat.idAsiento ? "selected" : seat.estado === "RETENIDO" ? "held" : seat.occupied ? "occupied" : "available";
}

export function buildAuditorium(seats: SeatMapItem[], aisleAfter: number[]) {
  const rows = [...new Set(seats.map(s => s.fila))].sort((a, b) => a.localeCompare(b, "es", { numeric: true }));
  const numbers = seats.map(s => s.numero);
  const first = numbers.length ? Math.min(...numbers) : 0;
  const last = numbers.length ? Math.max(...numbers) : 0;
  const aisles = [...new Set(aisleAfter)].filter(n => n >= first && n < last);
  const rowIndex = new Map(rows.map((row, i) => [row, i]));
  const xAt = (n: number) => 48 + (n - first) * 66 + aisles.filter(a => a < n).length * 42;
  const width = xAt(last) + 48;
  const depth = 170 + Math.max(0, rows.length - 1) * 76;
  const positions = seats.map(seat => ({ seat, x: xAt(seat.numero), y: 122 + (rowIndex.get(seat.fila) ?? 0) * 76 }));
  return { rows, positions, width, depth };
}

export function makeCamera(width: number, depth: number, angle: number, zoom: number) {
  const radians = angle * Math.PI / 180;
  const cos = Math.cos(radians), sin = Math.sin(radians);
  const elevation = 55 * Math.PI / 180;
  const raw = (x: number, y: number, z = 0) => {
    const dx = x - width / 2, dy = y - depth / 2;
    return { x: (dx * cos - dy * sin) * zoom, y: ((dx * sin + dy * cos) * Math.sin(elevation) - z * Math.cos(elevation)) * zoom };
  };
  const corners = [raw(0, 0, 28), raw(width, 0, 28), raw(width, depth, 0), raw(0, depth, 0), raw(0, 0, 0), raw(width, 0, 0), raw(width, depth, 28), raw(0, depth, 28)];
  const minX = Math.min(...corners.map(p => p.x)), maxX = Math.max(...corners.map(p => p.x));
  const minY = Math.min(...corners.map(p => p.y)), maxY = Math.max(...corners.map(p => p.y));
  const pad = 48;
  return {
    width: Math.ceil(maxX - minX + pad * 2), height: Math.ceil(maxY - minY + pad * 2),
    project(x: number, y: number, z = 0) { const p = raw(x, y, z); return { x: p.x - minX + pad, y: p.y - minY + pad }; }
  };
}

export function recommendSeat(layout: ReturnType<typeof buildAuditorium>, selectedId: number | null) {
  const targetY = 122 + Math.max(0, layout.rows.length - 1) * 76 * 0.35;
  const score = (p: (typeof layout.positions)[number]) => Math.hypot((p.x - layout.width / 2) * 1.35, p.y - targetY);
  return layout.positions.filter(p => getSeatStatus(p.seat, selectedId) === "available").sort((a, b) => score(a) - score(b) || a.seat.idAsiento - b.seat.idAsiento)[0]?.seat ?? null;
}
