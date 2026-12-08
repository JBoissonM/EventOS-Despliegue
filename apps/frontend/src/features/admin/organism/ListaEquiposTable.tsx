import { EquipoItem } from "../../../components/molecules/equipoItem";
import { Pagination } from "../../../components/molecules/Pagination";
import { usePagination } from "../../../hooks/usePagination";

interface Equipo {
  idEstadoEquipo: number;
  numeroEquipo: number;
  estado: boolean;
  idRecinto: number;
}

interface ListaEquiposTableProps {
  equipos: Equipo[];
  onToggleEquipo: (equipo: Equipo) => void;
}

export function ListaEquiposTable({ equipos, onToggleEquipo }: ListaEquiposTableProps) {
  const {
    currentPage: paginaActual,
    setCurrentPage: setPaginaActual,
    pageSize,
    totalItems,
    paginatedItems: equiposPaginados,
  } = usePagination(equipos, 6, equipos[0]?.idRecinto ?? 0);

  return (
    <div className="bg-white rounded-md border border-gray-300 shadow-sm p-6 sm:p-7 w-full">
      <div className="border-b border-gray-300 pb-3 mb-4 flex justify-between items-center font-semibold text-sm text-gray-900">
        <span className="w-36">Número de equipo</span>
        <div className="flex items-center space-x-3">
          <span>Inhabilitar</span>
          <div className="w-11" />
        </div>
      </div>

      <div className="space-y-3">
        {equiposPaginados.map((equipo) => (
          <EquipoItem key={equipo.idEstadoEquipo} equipo={equipo} onToggle={onToggleEquipo} />
        ))}
      </div>

      {totalItems > 0 && (
        <Pagination
          currentPage={paginaActual}
          totalItems={totalItems}
          pageSize={pageSize}
          onPageChange={setPaginaActual}
          itemLabel="equipos"
        />
      )}
    </div>
  );
}