import { useMemo } from "react";
import { Button } from "../../components/atoms/Button/Button";
import {
  useGestionUsuarios,
  type UsuarioSistema,
} from "../admin/hooks/useGestionUsuarios";
import { usePagination } from "../../hooks/usePagination";
import { PageContainer } from "../../components/templates/PageContainer";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { SearchField } from "../../components/molecules/SearchField";
import {
  FilterDropdown,
  type FilterOption,
} from "../../components/molecules/FilterDropdown";
import { ClearFiltersButton } from "../../components/molecules/ClearFiltersButton";
import { Pagination } from "../../components/molecules/Pagination";

const rolOptions: FilterOption[] = [
  { value: "Estudiante", label: "Estudiante" },
  { value: "Profesor", label: "Profesor" },
  { value: "Externo", label: "Externo" },
  { value: "Empresa", label: "Empresa" },
  { value: "No verificado", label: "Asistente (No verificado)" },
  { value: "Subdirección", label: "Subdirección" },
  { value: "Administrador", label: "Administrador" },
];

const estadoOptions: FilterOption[] = [
  { value: "Activo", label: "Activo" },
  { value: "Inactivo", label: "Inactivo" },
];

function esAsistenteNoVerificado(usuario: UsuarioSistema): boolean {
  const rolMin = (usuario.rol || "").trim().toLowerCase();
  return rolMin === "no verificado" || rolMin === "sin verificar";
}

export function GestionUsuarios() {
  const {
    usuarios,
    filtroRol,
    setFiltroRol,
    filtroEstado,
    setFiltroEstado,
    busqueda,
    setBusqueda,
    loading,
    modalConfirmacion,
    modalExito,
    usuarioSeleccionado,
    mensajeExito,
    abrirModalCambioEstatus,
    cerrarModalConfirmacion,
    cerrarModalExito,
    confirmarCambioEstatus,
  } = useGestionUsuarios();

  const usuariosFiltrados = useMemo(() => {
    return usuarios.filter((u) => {
      if (filtroEstado === "Activo" && !u.estatus) return false;
      if (filtroEstado === "Inactivo" && u.estatus) return false;
      if (filtroRol !== "Todos") {
        if (filtroRol === "No verificado") {
          return esAsistenteNoVerificado(u);
        }
        return u.rol.toLowerCase() === filtroRol.toLowerCase();
      }
      return true;
    });
  }, [usuarios, filtroRol, filtroEstado]);

  const hayFiltrosActivos =
    busqueda.trim() !== "" || filtroRol !== "Todos" || filtroEstado !== "Todos";

  const limpiarFiltros = () => {
    setBusqueda("");
    setFiltroRol("Todos");
    setFiltroEstado("Todos");
  };

  const {
    currentPage: paginaActual,
    setCurrentPage: setPaginaActual,
    pageSize,
    totalItems,
    paginatedItems: usuariosPaginados,
  } = usePagination(
    usuariosFiltrados,
    10,
    `${busqueda}\0${filtroRol}\0${filtroEstado}`,
  );

  return (
    <PageContainer>
      <div className="space-y-6 font-merriweather text-gray-800">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:justify-between">
          <div className="min-w-0 xl:max-w-sm xl:shrink-0">
            <PageHeader
              title="Gestión de usuarios"
              description="Directorio de usuarios registrados, roles y control de acceso"
              back={{ to: "/menu-admin", label: "Volver al menú" }}
            />
          </div>

          <div className="w-full min-w-0 space-y-3 xl:max-w-3xl">
            <SearchField
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por nombre o correo..."
              className="w-full"
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <FilterDropdown
                  label="Rol"
                  allLabel="Todos los roles"
                  allValue="Todos"
                  value={filtroRol}
                  options={rolOptions}
                  onChange={setFiltroRol}
                />
              </div>
              <div className="min-w-0">
                <FilterDropdown
                  label="Estado"
                  allLabel="Todos los estados"
                  allValue="Todos"
                  value={filtroEstado}
                  options={estadoOptions}
                  onChange={setFiltroEstado}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="inline-flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs text-amber-900">
            <span
              className="h-2 w-2 rounded-full bg-amber-500 shrink-0"
              aria-hidden="true"
            />
            <span>
              <strong>Asistente (No verificado):</strong> cuenta registrada sin
              verificación vigente aprobada por Subdirección.
            </span>
          </div>

          {hayFiltrosActivos && <ClearFiltersButton onClick={limpiarFiltros} />}
        </div>

        <div className="bg-white rounded-lg border border-gray-300 shadow-sm p-6 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-gray-300 text-gray-900 text-sm font-bold">
                <th className="py-3 px-4">Nombre</th>
                <th className="py-3 px-4">Correo</th>
                <th className="py-3 px-4">Rol</th>
                <th className="py-3 px-4 text-center">Estado</th>
                <th className="py-3 px-4 text-center">Acción</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-gray-500">
                    Cargando cuentas...
                  </td>
                </tr>
              ) : usuariosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-6 text-gray-500">
                    No se encontraron registros con este criterio.
                  </td>
                </tr>
              ) : (
                usuariosPaginados.map((usuario) => {
                  const noVerificado = esAsistenteNoVerificado(usuario);
                  return (
                    <tr
                      key={usuario.idUsuario}
                      className="border-b border-gray-200 hover:bg-gray-50 text-sm"
                    >
                      <td className="py-3 px-4">{usuario.nombre}</td>
                      <td className="py-3 px-4">{usuario.correo}</td>
                      <td className="py-3 px-4">
                        {noVerificado ? (
                          <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
                            <span
                              className="h-1.5 w-1.5 rounded-full bg-amber-500"
                              aria-hidden="true"
                            />
                            Asistente (No verificado)
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-md border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                            {usuario.rol}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold ${
                            usuario.estatus
                              ? "bg-green-100 text-green-800 border border-green-200"
                              : "bg-red-100 text-red-800 border border-red-200"
                          }`}
                        >
                          {usuario.estatus ? "Activo" : "Inactivo"}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Button
                          text={usuario.estatus ? "Inhabilitar" : "Habilitar"}
                          type="button"
                          variant={usuario.estatus ? "danger" : "success"}
                          onClick={() => abrirModalCambioEstatus(usuario)}
                          className="text-xs px-4 py-1.5 rounded-md shadow-sm"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          {!loading && totalItems > 0 && (
            <Pagination
              currentPage={paginaActual}
              totalItems={totalItems}
              pageSize={pageSize}
              onPageChange={setPaginaActual}
              itemLabel="cuentas"
            />
          )}
        </div>

        {modalConfirmacion && usuarioSeleccionado && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 space-y-6 font-merriweather animate-fadeIn">
              <h2 className="text-xl font-bold text-gray-900">
                {usuarioSeleccionado.estatus
                  ? "¿Inhabilitar cuenta de usuario?"
                  : "¿Habilitar cuenta de usuario?"}
              </h2>
              <p className="text-sm text-gray-700">
                ¿Desea{" "}
                {usuarioSeleccionado.estatus ? "inhabilitar" : "habilitar"} al
                usuario{" "}
                <span className="font-semibold">
                  {usuarioSeleccionado.nombre}
                </span>
                ?
              </p>
              <div className="flex justify-end space-x-3 pt-2">
                <Button
                  text="Cancelar"
                  type="button"
                  variant="secondary"
                  onClick={cerrarModalConfirmacion}
                  className="px-4 py-2 text-xs rounded-md"
                />
                <Button
                  text="Aceptar"
                  type="button"
                  variant="primary"
                  onClick={confirmarCambioEstatus}
                  className="px-4 py-2 text-xs rounded-md"
                />
              </div>
            </div>
          </div>
        )}

        {modalExito && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 space-y-6 font-merriweather animate-fadeIn">
              <h2 className="text-xl font-bold text-gray-900">
                Estado de cuenta actualizado
              </h2>
              <p className="text-sm text-gray-700">{mensajeExito}</p>
              <div className="flex justify-end pt-2">
                <Button
                  text="Aceptar"
                  type="button"
                  variant="primary"
                  onClick={cerrarModalExito}
                  className="px-5 py-2 text-xs rounded-md"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  );
}

export default GestionUsuarios;
