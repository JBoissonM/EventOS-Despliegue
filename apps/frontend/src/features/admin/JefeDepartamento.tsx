import { Button } from "../../components/atoms/Button/Button";
import { useJefeDepartamento } from "../admin/hooks/useJefeDepartamento";
import { usePagination } from "../../hooks/usePagination";
import { PageContainer } from "../../components/templates/PageContainer";
import { PageHeader } from "../../components/organisms/PageHeader/PageHeader";
import { SearchField } from "../../components/molecules/SearchField";
import { Pagination } from "../../components/molecules/Pagination";

export function JefeDepartamento() {
  const {
    activeTab,
    busqueda,
    setBusqueda,
    loading,
    mensajeExito,
    modalAbierto,
    usuarioSeleccionado,
    accionTipo,
    listaActual,
    handleTabChange,
    abrirModal,
    cerrarModal,
    ejecutarAccion,
  } = useJefeDepartamento();

  const {
    currentPage: paginaActual,
    setCurrentPage: setPaginaActual,
    pageSize,
    totalItems,
    paginatedItems: listaPaginada,
  } = usePagination(listaActual, 10, `${activeTab}\0${busqueda}`);

  return (
    <PageContainer>
      <div className="space-y-6 font-merriweather text-gray-800">
        <PageHeader
          title="Jefes de departamento"
          description="Gestiona los permisos y asignaciones de jefaturas departamentales"
          back={{ to: "/menu-admin", label: "Volver al menú" }}
        />

        {mensajeExito && (
          <div className="bg-[#38761d] text-white px-4 py-3 rounded-md flex items-center space-x-2 shadow-md max-w-xl">
            <span>✓</span>
            <span className="text-sm font-medium">{mensajeExito}</span>
          </div>
        )}

        <div className="bg-white rounded-lg border border-gray-300 shadow-sm max-w-5xl mx-auto overflow-hidden">
          <div className="flex border-b border-gray-300 bg-gray-50">
            <button
              onClick={() => handleTabChange("asignar")}
              className={`px-6 py-3 text-sm font-semibold transition-colors border-r border-gray-300 ${
                activeTab === "asignar"
                  ? "bg-[#e2d5d8] text-gray-900 border-b-2 border-b-[#5c1d33]"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Asignar Jefe
            </button>
            <button
              onClick={() => handleTabChange("revocar")}
              className={`px-6 py-3 text-sm font-semibold transition-colors ${
                activeTab === "revocar"
                  ? "bg-[#e2d5d8] text-gray-900 border-b-2 border-b-[#5c1d33]"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              Revocar Jefe
            </button>
          </div>

          <div className="p-6 space-y-6">
            <div className="max-w-md">
              <SearchField
                value={busqueda}
                onChange={setBusqueda}
                placeholder="Buscar correo o nombre..."
                className="w-full"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-300 text-gray-900 text-sm font-bold">
                    <th className="py-3 px-4">No. Empleado</th>
                    <th className="py-3 px-4">Nombre</th>
                    <th className="py-3 px-4">Correo Institucional</th>
                    <th className="py-3 px-4 text-left">Acción</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="text-center py-6 text-gray-500"
                      >
                        Cargando registros...
                      </td>
                    </tr>
                  ) : listaActual.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="text-center py-6 text-gray-500"
                      >
                        No se encontraron registros.
                      </td>
                    </tr>
                  ) : (
                    listaPaginada.map((item) => (
                      <tr
                        key={item.idUsuario}
                        className="border-b border-gray-200 hover:bg-gray-50 text-sm"
                      >
                        <td className="py-3 px-4">{item.boleta}</td>
                        <td className="py-3 px-4">{item.nombre}</td>
                        <td className="py-3 px-4">
                          {item.correoInstitucional}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {activeTab === "asignar" ? (
                            <Button
                              text="Asignar Jefe"
                              type="button"
                              variant="primary"
                              onClick={() => abrirModal(item, "asignar")}
                              className="text-xs px-4 py-1.5 rounded-md shadow whitespace-nowrap"
                            />
                          ) : (
                            <Button
                              text="Revocar"
                              type="button"
                              variant="primary"
                              onClick={() => abrirModal(item, "revocar")}
                              className="text-xs px-4 py-1.5 rounded-md shadow"
                            />
                          )}
                        </td>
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
                  itemLabel={activeTab === "asignar" ? "candidatos" : "jefes"}
                />
              )}
            </div>
          </div>
        </div>

        {modalAbierto && usuarioSeleccionado && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-lg shadow-xl max-w-md w-full p-6 space-y-6 animate-fadeIn font-merriweather">
              <h2 className="text-xl font-bold text-gray-900">
                {accionTipo === "asignar"
                  ? "Asignar Jefe de Departamento"
                  : "Revocar Jefe de Departamento"}
              </h2>
              <p className="text-sm text-gray-700">
                {accionTipo === "asignar"
                  ? `¿Deseas asignar los permisos de Jefe de Departamento a ${usuarioSeleccionado.nombre}?`
                  : `¿Deseas revocar la Jefatura a ${usuarioSeleccionado.nombre}?`}
              </p>
              <div className="flex justify-end space-x-3 pt-2">
                <Button
                  text="Cancelar"
                  type="button"
                  variant="outline"
                  onClick={cerrarModal}
                  className="px-4 py-2 text-xs rounded-md"
                />
                <Button
                  text={accionTipo === "asignar" ? "Asignar" : "Confirmar"}
                  type="button"
                  variant="primary"
                  onClick={ejecutarAccion}
                  className="px-4 py-2 text-xs rounded-md"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </PageContainer>
  );
}

export default JefeDepartamento;
