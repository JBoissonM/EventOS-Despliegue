import { Component, lazy, Suspense, useState, type ReactNode } from "react";
import { Box, LayoutGrid } from "lucide-react";
import { SeatMap, type SeatMapProps } from "./SeatMap";

const SeatMap3D = lazy(() => import("./SeatMap3D"));

class Map3DErrorBoundary extends Component<{ children: ReactNode; onBack: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="space-y-3 rounded-xl border border-eventos-panel-border bg-eventos-surface p-4">
      <p>No fue posible cargar la vista 3D. Tu reservación sigue utilizando el sistema original.</p>
      <button type="button" onClick={this.props.onBack} className="min-h-11 rounded-md bg-eventos-primary px-4 font-semibold text-eventos-on-primary">Volver al plano 2D</button>
    </div>;
  }
}

export function SeatMapExperience(props: SeatMapProps) {
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  if (!props.seats.length) return <SeatMap {...props} />;

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-eventos-panel-border bg-eventos-surface p-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-eventos-muted-text">Explora el recinto</p>
          <p className="text-sm text-eventos-body-text">Dos vistas, una misma reservación.</p>
        </div>
        <div role="group" aria-label="Vista del mapa" className="flex gap-1 rounded-lg bg-eventos-panel-surface p-1">
          {([ ["2d", "Plano 2D", LayoutGrid], ["3d", "Vista 3D", Box] ] as const).map(([value, label, Icon]) => (
            <button key={value} type="button" aria-pressed={mode === value} onClick={() => setMode(value)} className={`inline-flex min-h-11 items-center gap-2 rounded-md px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-eventos-primary ${mode === value ? "bg-eventos-primary text-eventos-on-primary" : "text-eventos-body-text hover:bg-eventos-surface"}`}>
              <Icon size={17} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      </div>
      {mode === "3d" ? (
        <Map3DErrorBoundary onBack={() => setMode("2d")}><Suspense fallback={<p role="status" className="rounded-xl border border-eventos-panel-border p-4 text-eventos-muted-text">Preparando la vista 3D… Puedes volver al plano 2D.</p>}>
          <SeatMap3D {...props} />
        </Suspense></Map3DErrorBoundary>
      ) : <SeatMap {...props} />}
    </div>
  );
}
