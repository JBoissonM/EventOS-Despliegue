import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Crosshair, Minus, Plus, RotateCcw, RotateCw, Sparkles } from "lucide-react";
import type { SeatMapProps } from "./SeatMap";
import { buildAuditorium, getSeatStatus, makeCamera, recommendSeat } from "../../utils/auditoriumGeometry";
import { createAuditoriumControls } from "../../utils/auditoriumControls";
import "./seat-map-3d.css";

const labels = { available: "Disponible", held: "En proceso", occupied: "Ocupado", selected: "Seleccionado" } as const;
const actionClass = "eventos-3d-control";

export default function SeatMap3D({ seats, selectedSeatId, onSelect, disabled = false, pendingSeatId = null, aisleAfter = [], venueName }: SeatMapProps) {
  const [{ angle, zoom }, setView] = useState({ angle: -15, zoom: 1 });
  const [suggestion, setSuggestion] = useState<number | null>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const controls = useRef<ReturnType<typeof createAuditoriumControls> | null>(null);
  const layout = useMemo(() => buildAuditorium(seats, aisleAfter), [seats, aisleAfter]);
  const camera = useMemo(() => makeCamera(layout.width, layout.depth, angle, 1), [layout.width, layout.depth, angle]);
  const candidate = recommendSeat(layout, selectedSeatId);
  const suggested = seats.find(s => s.idAsiento === suggestion);
  const validSuggestion = suggested && getSeatStatus(suggested, selectedSeatId) === "available" ? suggested : null;
  const selected = layout.positions.find(p => p.seat.idAsiento === selectedSeatId);
  const blocked = disabled || pendingSeatId !== null;

  useLayoutEffect(() => {
    if (!viewport.current) return;
    const controller = createAuditoriumControls(viewport.current, layout.width, layout.depth, setView);
    controls.current = controller;
    return () => { controller.destroy(); controls.current = null; };
  }, [layout.width, layout.depth]);

  const center = (id: number) => controls.current?.center(id);

  const polygon = (points: [number, number, number?][]) => points.map(([x, y, z]) => { const p = camera.project(x, y, z); return `${p.x},${p.y}`; }).join(" ");
  const floor = polygon([[0, 0], [layout.width, 0], [layout.width, layout.depth], [0, layout.depth]]);
  const stageLeft = layout.width * 0.13, stageRight = layout.width * 0.87;
  const stage = polygon([[stageLeft, 16, 24], [stageRight, 16, 24], [stageRight, 82, 24], [stageLeft, 82, 24]]);
  const stageFront = polygon([[stageLeft, 82], [stageRight, 82], [stageRight, 82, 24], [stageLeft, 82, 24]]);
  const stageLabel = camera.project(layout.width / 2, 49, 25);
  return (
    <section aria-label="Vista tridimensional esquemática del auditorio" className="eventos-3d space-y-4 text-eventos-body-text">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-eventos-muted-text">EventOS · Auditorio interactivo</p>
        <h2 className="text-xl font-bold text-eventos-ink">{venueName ?? "Selecciona tu asiento"}</h2>
        <p className="mt-1 text-sm">Arrastra el plano para moverte y gira la rueda para acercar o alejar. Shift + arrastrar o botón derecho para girar.</p>
        <p className="mt-1 text-xs text-eventos-muted-text">En móvil, arrastra con un dedo y acerca con dos. Desplaza la página fuera del mapa. Representación esquemática, no a escala ni guía de evacuación.</p>
      </div>
      <div role="group" aria-label="Controles de cámara" className="flex flex-wrap items-center gap-2">
        <button type="button" className={actionClass} aria-label="Girar a la izquierda" disabled={angle <= -35} onClick={() => controls.current?.rotate(-10)}><RotateCcw size={17} aria-hidden="true" /></button>
        <button type="button" className={actionClass} aria-label="Girar a la derecha" disabled={angle >= 35} onClick={() => controls.current?.rotate(10)}><RotateCw size={17} aria-hidden="true" /></button>
        <button type="button" className={actionClass} aria-label="Alejar" onClick={() => controls.current?.zoom(1 / 1.2)}><Minus size={17} aria-hidden="true" /></button>
        <span className="min-w-12 text-center text-sm font-semibold tabular-nums">{Math.round(zoom * 100)}%</span>
        <button type="button" className={actionClass} aria-label="Acercar" disabled={zoom >= 2.8} onClick={() => controls.current?.zoom(1.2)}><Plus size={17} aria-hidden="true" /></button>
        <button type="button" className={actionClass} onClick={() => controls.current?.reset()}>Restablecer</button>
        {selected && <button type="button" className={actionClass} onClick={() => center(selected.seat.idAsiento)}><Crosshair size={17} aria-hidden="true" /> Centrar selección</button>}
      </div>
      <div ref={viewport} tabIndex={0} role="region" aria-label="Plano interactivo de butacas. Flechas para mover, Shift y flechas izquierda o derecha para girar, más y menos para zoom, Inicio para restablecer." className="eventos-3d-viewport">
        <div className="eventos-3d-scene" style={{ width: camera.width, height: camera.height }}>
          <svg aria-hidden="true" width={camera.width} height={camera.height} className="absolute inset-0 pointer-events-none">
            <polygon points={floor} className="eventos-3d-floor" />
            <polygon points={stageFront} className="eventos-3d-stage-side" />
            <polygon points={stage} className="eventos-3d-stage" />
            <text x={stageLabel.x} y={stageLabel.y} textAnchor="middle" dominantBaseline="central" className="eventos-3d-stage-label">ESCENARIO</text>
            {layout.rows.map((row, i) => { const p = camera.project(15, 122 + i * 76); return <text key={row} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" className="eventos-3d-row">{row}</text>; })}
            {selected && (() => { const a = camera.project(selected.x, selected.y), b = camera.project(layout.width / 2, 82); return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="eventos-3d-sightline" />; })()}
          </svg>
          {layout.positions.map(({ seat, x, y }) => {
            const p = camera.project(x, y, 4), status = getSeatStatus(seat, selectedSeatId);
            return <button key={seat.idAsiento} data-seat-id={seat.idAsiento} data-status={status} data-suggested={validSuggestion?.idAsiento === seat.idAsiento || undefined} type="button" disabled={blocked || status === "held" || status === "occupied"} aria-pressed={status === "selected"} aria-label={`Asiento ${seat.fila}${seat.numero}, ${labels[status]}${validSuggestion?.idAsiento === seat.idAsiento ? ", sugerido" : ""}`} title={`${seat.fila}${seat.numero} · ${labels[status]}`} onClick={() => onSelect(seat.idAsiento)} className="eventos-3d-seat" style={{ left: p.x, top: p.y, width: 44, height: 44 }}><span>{seat.fila}{seat.numero}</span></button>;
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm" aria-label="Leyenda de la vista 3D">
        {(Object.keys(labels) as (keyof typeof labels)[]).map(status => <span key={status} className="inline-flex items-center gap-2"><span data-status={status} className="eventos-3d-swatch" aria-hidden="true" />{labels[status]}</span>)}
      </div>
      {pendingSeatId !== null && <p role="status" className="text-sm font-semibold text-eventos-secondary">Actualizando asiento…</p>}
      <div className="eventos-3d-insight">
        <div className="min-w-0">
          <p className="font-semibold text-eventos-ink">{selected ? `Tu selección: ${selected.seat.fila}${selected.seat.numero}` : "Encuentra una buena ubicación"}</p>
          <p className="mt-1 text-xs text-eventos-muted-text">{selected ? "La línea discontinua indica la orientación aproximada hacia el centro del escenario." : "Sugerimos una butaca libre, centrada y cercana al primer tercio de filas. No evalúa la visibilidad real."}</p>
          {suggestion !== null && <p role="status" className="mt-2 text-sm font-semibold text-eventos-body-text">{validSuggestion ? `Sugerencia: ${validSuggestion.fila}${validSuggestion.numero}. Selecciónala para apartarla.` : "La sugerencia ya no está disponible o fue seleccionada."}</p>}
        </div>
        <button type="button" disabled={blocked || !candidate} className={actionClass} onClick={() => { if (candidate) { setSuggestion(candidate.idAsiento); center(candidate.idAsiento); } }}><Sparkles size={18} aria-hidden="true" /> Sugerir asiento</button>
      </div>
    </section>
  );
}
