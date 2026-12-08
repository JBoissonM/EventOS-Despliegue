import { useMemo, useState } from "react";
import { Button } from "../../components/atoms/Button/Button";
import { Modal } from "../../components/molecules/Modal";
import { useBitacoraGeneral } from "../admin/hooks/useBitacoraGeneral";
import { usePagination } from "../../hooks/usePagination";
import { PageContainer } from "../../components/templates/PageContainer";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { SearchField } from "../../components/molecules/SearchField";
import { FilterDropdown, type FilterOption } from "../../components/molecules/FilterDropdown";
import { DateRangeFields } from "../../components/molecules/DateRangeFields";
import { ClearFiltersButton } from "../../components/molecules/ClearFiltersButton";
import { Pagination } from "../../components/molecules/Pagination";

type FiltroFechaBitacora = "todas" | "hoy" | "ultimos_7" | "este_mes" | "personalizado";
type FiltroHorarioBitacora = "todos" | "manana" | "tarde" | "noche" | "personalizado";

const fechaOptions: FilterOption[] = [
  { value: "hoy", label: "Hoy" },
  { value: "ultimos_7", label: "Últimos 7 días" },
  { value: "este_mes", label: "Este mes" },
  { value: "personalizado", label: "Rango personalizado" },
];

const horarioOptions: FilterOption[] = [
  { value: "manana", label: "Mañana (06:00 – 11:59)" },
  { value: "tarde", label: "Tarde (12:00 – 17:59)" },
  { value: "noche", label: "Noche (18:00 – 23:59)" },
  { value: "personalizado", label: "Rango de horas personalizado" },
];

const estadosBase = ["Aceptado", "En Proceso", "Rechazado", "Cancelado", "Finalizado"];

function normalizarFechaIso(fechaRaw: string): string | null {
  const limpio = (fechaRaw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(limpio)) {
    return limpio.slice(0, 10);
  }
  const matchLatam = limpio.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (matchLatam) {
    return `${matchLatam[3]}-${matchLatam[2]}-${matchLatam[1]}`;
  }
  return null;
}

function obtenerHoyCdmxIso(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function BitacoraGeneral() {
  const {
    bitacora,
    busqueda,
    setBusqueda,
    loading,
    modalExito,
    handleExportar,
    cerrarModalExito,
  } = useBitacoraGeneral();

  const [filtroEstado, setFiltroEstado] = useState("");
  const [filtroFecha, setFiltroFecha] = useState<FiltroFechaBitacora>("todas");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [filtroHorario, setFiltroHorario] = useState<FiltroHorarioBitacora>("todos");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");

  const estadoOptions: FilterOption[] = useMemo(() => {
    const conjunto = new Set<string>(estadosBase);
    for (const item of bitacora) {
      if (item.estado?.trim()) conjunto.add(item.estado.trim());
    }
    return Array.from(conjunto).map((estado) => ({ value: estado, label: estado }));
  }, [bitacora]);

  const bitacoraFiltrada = useMemo(() => {
    const hoyIso = obtenerHoyCdmxIso();
    const [hoyAnio, hoyMes, hoyDia] = hoyIso.split("-").map(Number);
    const hoyDate = new Date(hoyAnio, hoyMes - 1, hoyDia);
    const hace7Date = new Date(hoyDate);
    hace7Date.setDate(hace7Date.getDate() - 6);

    return bitacora.filter((item) => {
      if (
        filtroEstado &&
        item.estado.trim().toLowerCase() !== filtroEstado.trim().toLowerCase()
      ) {
        return false;
      }

      if (filtroFecha !== "todas") {
        const iso = normalizarFechaIso(item.fecha);
        if (!iso) return false;

        if (filtroFecha === "hoy" && iso !== hoyIso) {
          return false;
        }
        if (filtroFecha === "este_mes" && iso.slice(0, 7) !== hoyIso.slice(0, 7)) {
          return false;
        }
        if (filtroFecha === "ultimos_7") {
          const [a, m, d] = iso.split("-").map(Number);
          const itemDate = new Date(a, m - 1, d);
          if (itemDate < hace7Date || itemDate > hoyDate) return false;
        }
        if (filtroFecha === "personalizado") {
          if (fechaInicio && iso < fechaInicio) return false;
          if (fechaFin && iso > fechaFin) return false;
        }
      }

      if (filtroHorario !== "todos") {
        const hm = (item.hora || "").trim().slice(0, 5);
        if (!/^\d{2}:\d{2}$/.test(hm)) return false;

        if (filtroHorario === "manana" && (hm < "06:00" || hm > "11:59")) {
          return false;
        }
        if (filtroHorario === "tarde" && (hm < "12:00" || hm > "17:59")) {
          return false;
        }
        if (filtroHorario === "noche" && (hm < "18:00" || hm > "23:59")) {
          return false;
        }
        if (filtroHorario === "personalizado") {
          if (horaInicio && hm < horaInicio) return false;
          if (horaFin && hm > horaFin) return false;
        }
      }

      return true;
    });
  }, [
    bitacora,
    filtroEstado,
    filtroFecha,
    fechaInicio,
    fechaFin,
    filtroHorario,
    horaInicio,
    horaFin,
  ]);

  const hayFiltrosActivos =
    busqueda.trim() !== "" ||
    filtroEstado !== "" ||
    filtroFecha !== "todas" ||
    filtroHorario !== "todos" ||
    fechaInicio !== "" ||
    fechaFin !== "" ||
    horaInicio !== "" ||
    horaFin !== "";

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroEstado("");
    setFiltroFecha("todas");
    setFechaInicio("");
    setFechaFin("");
    setFiltroHorario("todos");
    setHoraInicio("");
    setHoraFin("");
  };

  const {
    currentPage: paginaActual,
    setCurrentPage: setPaginaActual,
    pageSize,
    totalItems,
    paginatedItems: bitacoraPaginada,
  } = usePagination(
    bitacoraFiltrada,
    10,
    `${busqueda}\0${filtroEstado}\0${filtroFecha}\0${fechaInicio}\0${fechaFin}\0${filtroHorario}\0${horaInicio}\0${horaFin}`,
  );

  return (
    <PageContainer>
      <div className="space-y-6 font-merriweather text-gray-800">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 xl:max-w-sm xl:shrink-0">
            <PageHeader
              title="Bitácora de movimientos"
              description="Historial cronológico de cambios de estado y registros de eventos"
              back={{ to: "/menu-admin", label: "Volver al menú" }}
            />
          </div>

          <div className="w-full min-w-0 space-y-3 xl:max-w-4xl">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <SearchField
                value={busqueda}
                onChange={setBusqueda}
                placeholder="Buscar evento o usuario..."
                className="w-full flex-1"
              />
              <Button
                text="Exportar CSV"
                type="button"
                variant="primary"
                onClick={handleExportar}
                className="px-6 py-2.5 rounded-lg text-sm shadow transition-colors shrink-0"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="min-w-0">
                <FilterDropdown
                  label="Estado"
                  allLabel="Todos los estados"
                  value={filtroEstado}
                  options={estadoOptions}
                  onChange={setFiltroEstado}
                />
              </div>

              <div className="min-w-0">
                <FilterDropdown
                  label="Fecha"
                  allLabel="Todas las fechas"
                  allValue="todas"
                  value={filtroFecha}
                  options={fechaOptions}
                  onChange={(val) => setFiltroFecha(val as FiltroFechaBitacora)}
                />
              </div>

              <div className="min-w-0">
                <FilterDropdown
                  label="Horario"
                  allLabel="Cualquier hora"
                  allValue="todos"
                  value={filtroHorario}
                  options={horarioOptions}
                  onChange={(val) => setFiltroHorario(val as FiltroHorarioBitacora)}
                />
              </div>
            </div>
          </div>
        </div>

        {filtroFecha === "personalizado" && (
          <DateRangeFields
            startDate={fechaInicio}
            endDate={fechaFin}
            onStartDateChange={setFechaInicio}
            onEndDateChange={setFechaFin}
          />
        )}

        {filtroHorario === "personalizado" && (
          <div className="grid w-full min-w-0 grid-cols-1 gap-3 rounded-lg border border-eventos-panel-border bg-eventos-surface p-4 sm:grid-cols-2">
            <label className="flex min-w-0 flex-col gap-2">
              <span className="text-sm font-semibold text-eventos-ink">
                Hora inicial
              </span>
              <input
                type="time"
                value={horaInicio}
                max={horaFin || undefined}
                onChange={(e) => setHoraInicio(e.target.value)}
                className="h-11 w-full rounded-md border border-eventos-panel-border bg-white px-3 text-sm text-gray-800 focus-visible:outline-2 focus-visible:outline-eventos-primary"
              />
            </label>
            <label className="flex min-w-0 flex-col gap-2">
              <span className="text-sm font-semibold text-eventos-ink">
                Hora final
              </span>
              <input
                type="time"
                value={horaFin}
                min={horaInicio || undefined}
                onChange={(e) => setHoraFin(e.target.value)}
                className="h-11 w-full rounded-md border border-eventos-panel-border bg-white px-3 text-sm text-gray-800 focus-visible:outline-2 focus-visible:outline-eventos-primary"
              />
            </label>
          </div>
        )}

        {hayFiltrosActivos && (
          <div className="flex justify-end">
            <ClearFiltersButton onClick={limpiarFiltros} />
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-300 shadow-sm p-6 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-300 text-gray-900 text-sm font-bold">
                <th className="py-3 px-4">Evento</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Usuario</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Hora</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-gray-500">Cargando registros de bitácora...</td>
                </tr>
              ) : bitacoraFiltrada.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-gray-500">
                    {hayFiltrosActivos
                      ? "No se encontraron movimientos que coincidan con los filtros seleccionados."
                      : "No se encontraron movimientos registrados."}
                  </td>
                </tr>
              ) : (
                bitacoraPaginada.map((item, index) => (
                  <tr key={item.idBitacoraEvento || index} className="border-b border-gray-200 hover:bg-gray-50 text-sm">
                    <td className="py-3 px-4">{item.evento}</td>
                    <td className="py-3 px-4">{item.estado}</td>
                    <td className="py-3 px-4">{item.usuario}</td>
                    <td className="py-3 px-4">{item.fecha}</td>
                    <td className="py-3 px-4">{item.hora}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {!loading && totalItems > 0 && (
            <Pagination
              currentPage={paginaActual}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setPaginaActual}
              itemLabel="movimientos"
            />
          )}
        </div>
        
        <div className="text-center">     
          <Modal mostrarModal={modalExito} cerrarModal={cerrarModalExito} titulo="Bitácora exportada correctamente" contenido="">
            <div className="flex justify-end pt-4">
              <Button text="Aceptar" type="button" variant="primary" onClick={cerrarModalExito} className="px-4 py-1.5 text-xs rounded-md shadow"/>
            </div>
          </Modal>
        </div>     
      </div>
    </PageContainer>
  );
}

export default BitacoraGeneral;