import { useMemo, useState } from "react";
import { PageContainer } from "../../components/templates/PageContainer";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { Button } from "../../components/atoms/Button/Button";
import { EspacioCard } from "../../components/organisms/EspacioCard/EspacioCard";
import { Modal } from "../../components/molecules/Modal";
import { SearchField } from "../../components/molecules/SearchField";
import { FilterDropdown, type FilterOption } from "../../components/molecules/FilterDropdown";
import { ClearFiltersButton } from "../../components/molecules/ClearFiltersButton";
import { Pagination } from "../../components/molecules/Pagination";
import { usePagination } from "../../hooks/usePagination";
import { useGestionEspacios, type Espacio } from "../admin/hooks/useGestionEspacios";

const tipoOptions: FilterOption[] = [
  { value: "auditorio", label: "Auditorio" },
  { value: "sala", label: "Sala" },
  { value: "laboratorio", label: "Laboratorio" },
];

const estadoOptions: FilterOption[] = [
  { value: "habilitado", label: "Habilitado" },
  { value: "inhabilitado", label: "Inhabilitado" },
];

function obtenerCategoriaEspacio(espacio: Espacio): string {
  const fuente = `${espacio.tipo ?? ""} ${espacio.nombre}`.toLowerCase();
  if (fuente.includes("auditorio")) return "auditorio";
  if (fuente.includes("sala")) return "sala";
  if (fuente.includes("laboratorio")) return "laboratorio";
  return "otro";
}

export function GestionEspacios() {
  const {
    espacios,
    loading,
    error,
    modalAbierto,
    setModalAbierto,
    isInhabilitando,
    handlePreToggle,
    handleConfirmToggle,
    handleGestionarEquipos,
  } = useGestionEspacios();

  const [busqueda, setBusqueda] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");

  const espaciosFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLowerCase();
    return espacios.filter((espacio) => {
      if (termino && !espacio.nombre.toLowerCase().includes(termino)) {
        return false;
      }
      if (filtroTipo && obtenerCategoriaEspacio(espacio) !== filtroTipo) {
        return false;
      }
      if (filtroEstado === "habilitado" && espacio.idEstadoRecinto !== 1) {
        return false;
      }
      if (filtroEstado === "inhabilitado" && espacio.idEstadoRecinto === 1) {
        return false;
      }
      return true;
    });
  }, [espacios, busqueda, filtroTipo, filtroEstado]);

  const hayFiltros = busqueda.trim() !== "" || filtroTipo !== "" || filtroEstado !== "";
  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroTipo("");
    setFiltroEstado("");
  };

  const {
    currentPage: paginaActual,
    setCurrentPage: setPaginaActual,
    pageSize,
    totalItems,
    paginatedItems: espaciosPaginados,
  } = usePagination(espaciosFiltrados, 6, `${busqueda}\0${filtroTipo}\0${filtroEstado}`);

  return (
    <PageContainer>
      <div className="space-y-6 font-merriweather text-gray-800">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 xl:max-w-sm xl:shrink-0">
            <PageHeader
              title="Gestión de espacios físicos"
              description="Administra los recintos de ESCOM"
              back={{ to: "/menu-admin", label: "Volver al menú" }}
            />
          </div>

          <div className="w-full min-w-0 space-y-3 xl:max-w-3xl">
            <SearchField
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar espacio físico..."
              className="w-full"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <FilterDropdown
                  label="Tipo"
                  allLabel="Todos los tipos"
                  value={filtroTipo}
                  options={tipoOptions}
                  onChange={setFiltroTipo}
                />
              </div>
              <div className="min-w-0">
                <FilterDropdown
                  label="Estado"
                  allLabel="Todos los estados"
                  value={filtroEstado}
                  options={estadoOptions}
                  onChange={setFiltroEstado}
                />
              </div>
            </div>
          </div>
        </div>

        {hayFiltros && (
          <div className="flex justify-end">
            <ClearFiltersButton onClick={limpiarFiltros} />
          </div>
        )}

        {loading && <p className="text-sm text-gray-600">Cargando espacios...</p>}
        {error && <p className="text-sm text-eventos-error">{error}</p>}

        {!loading && !error && espaciosFiltrados.length === 0 ? (
          <div className="rounded-lg border border-gray-300 bg-white p-8 text-center text-sm text-gray-500 shadow-sm">
            No se encontraron espacios físicos con los filtros seleccionados.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
            {!loading && espaciosPaginados.map((espacio) => (
              <EspacioCard 
                key={espacio.idRecinto} 
                espacio={espacio} 
                onToggleEstado={handlePreToggle} 
                onGestionarEquipos={handleGestionarEquipos}
              />
            ))}
          </div>
        )}

        {!loading && totalItems > 0 && (
          <Pagination
            currentPage={paginaActual}
            totalItems={totalItems}
            pageSize={pageSize}
            onPageChange={setPaginaActual}
            itemLabel="espacios"
          />
        )}

        <Modal titulo={isInhabilitando ? "Inhabilitar espacio físico" : "Habilitar espacio físico"} contenido="" mostrarModal={modalAbierto} cerrarModal={() => setModalAbierto(false)}>
          <div className="space-y-4 font-merriweather text-sm text-gray-700">
            <p>
              {isInhabilitando 
                ? "¿Estas seguro de inhabilitar este espacio físico? Los eventos programados podrían verse afectados."
                : "El espacio volverá a estar disponible para la programación de eventos."}
            </p>
            <div className="flex justify-end space-x-3 pt-2">
              <Button text="Cancelar" variant="outline" type="button" onClick={() => setModalAbierto(false)} className="px-5 py-2 rounded-md transition-colors shadow"/>
              <Button text={isInhabilitando ? "Inhabilitar" : "Habilitar"} type="button" onClick={handleConfirmToggle} className={`px-5 py-2 rounded-md transition-colors shadow`}/>
            </div>
          </div>
        </Modal>
      </div>
    </PageContainer>
  );
}

export default GestionEspacios;