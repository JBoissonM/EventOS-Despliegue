---
caso_de_uso: "CU-35"
nombre: "Gestionar espacios físicos"
actor: "Administrador"
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-35: Gestionar espacios físicos

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:**

Permitir al Administrador consultar y modificar el estado operativo de los espacios físicos registrados en la plataforma (`Habilitado`, `Inhabilitado` o `Mantenimiento`), sin que puedan crearse, eliminarse espacios ni editarse manualmente sus aforos máximos oficiales (el aforo de laboratorios se recalcula automáticamente desde `CU-36`).

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-35 Gestionar espacios físicos** |
| **Autor** | Zempoalteca Salinas Enrique |
| **Actor** | Administrador |
| **Propósito** | Permitir al Administrador mantener actualizada la información de los espacios físicos de la Escuela Superior de Cómputo (ESCOM) —**Auditorio Principal (`242`)**, **Sala 14 (`100`)** y **Laboratorios `2104`–`2107` (`36` equipos para alumno + `1` estación docente)**—, controlando su aforo máximo oficial sin sobrecupo (`RN-07`, techo operativo en `min(cupoMaximo, aforoRecinto)`) y disponibilidad mediante la modificación de su estado operativo. |
| **Entradas** | • ID del Administrador autenticado, obtenido de la sesión activa.<br>• ID del recinto seleccionado.<br>• Nuevo estado del recinto: `Habilitado` (`Activo`), `Mantenimiento` o `Inhabilitado` (`Inactivo`).<br>• Confirmación de los cambios realizados. |
| **Salidas** | • Pantalla **UI22** "Panel de Gestión de Espacios Físicos".<br>• Listado de tarjetas representativas de los recintos registrados, mostrando su nombre, aforo actual y estado operativo.<br>• Mensaje de confirmación **MSG-P-06** "¿Desea confirmar la actualización del recinto seleccionado?".<br>• Mensaje informativo **MSG-I-13** "Operación realizada con éxito. Recinto actualizado.".<br>• Actualización del estado operativo del recinto (`PATCH /espacios/:id/estado`). |
| **Precondiciones** | • El actor debe contar con una cuenta registrada y activa dentro de la plataforma.<br>• El actor debe haber iniciado sesión correctamente mediante el CU-01 "Iniciar Sesión".<br>• El actor debe tener asignado el rol de Administrador.<br>• El espacio físico que se desea modificar debe encontrarse previamente registrado en la base de datos. |
| **Postcondiciones** | • El estado operativo del recinto seleccionado se actualiza correctamente en la base de datos.<br>• Si el recinto cambia al estado "Mantenimiento" o "Inhabilitado", deja de estar disponible para nuevas solicitudes y reservas de eventos (`RECINTO_INHABILITADO` en disponibilidad).<br>• Si el recinto cambia al estado "Habilitado", vuelve a estar disponible para nuevas solicitudes.<br>• Los recintos conservan su registro en la base de datos independientemente de su estado operativo.<br>• Si el Administrador cancela la operación, el estado del recinto permanece sin modificaciones.<br>• La sesión del Administrador permanece activa. |
| **Errores** | • Se mostrará el mensaje **MSG-E-18** "Error de conexión con la base de datos al cargar las tarjetas.", cuando el sistema no pueda recuperar la información de los recintos.<br>• Se mostrará el mensaje **MSG-E-08** "Error de conexión con la base de datos.", cuando ocurra una falla al actualizar el estado del recinto. |
| **Tipo** | Primario para el actor Administrador. |

**Trayectorias del caso de uso:**


### Trayectoria Principal

1. Selecciona la opción "Gestionar espacios físicos" desde la pantalla **UI26** "Menú Principal de Administrador".
2. Consulta en la base de datos la información de los espacios físicos registrados en la plataforma. [Trayectoria B]
3. Muestra la pantalla **UI22** "Panel de Gestión de Espacios Físicos", presentando las tarjetas de los recintos con su nombre, tipo, aforo máximo y estado operativo.
4. Selecciona la tarjeta correspondiente al recinto que desea modificar.
5. Muestra la información actual del recinto seleccionado, permitiendo modificar únicamente su estado operativo (`Habilitado`, `Mantenimiento` o `Inhabilitado`); el aforo físico oficial permanece fijo en interfaz (`242` Auditorio, `100` Sala 14 y en laboratorios recalculado por `CU-36`).
6. Selecciona el nuevo estado del recinto y presiona [Guardar cambios].
7. Muestra el modal de confirmación **MSG-P-06** "¿Desea confirmar la actualización del recinto seleccionado?", con las opciones [Aceptar] y [Cancelar]. [Trayectoria A]
8. Confirma la modificación seleccionando el botón [Aceptar]. [Trayectoria A]
9. Actualiza el estado operativo del recinto mediante `PATCH /espacios/:id/estado`. [Trayectoria B]
10. Muestra el mensaje **MSG-I-13** "Operación realizada con éxito. Recinto actualizado.".
11. Actualiza la tarjeta correspondiente en **UI22**, mostrando el nuevo estado operativo.
12. Visualiza la confirmación de los cambios realizados y finaliza la operación.

*Fin de la trayectoria.*


### Trayectoria alternativa A: Cancelar la modificación del recinto

> **Condición:** Ocurre en los pasos 9 u 10 de la trayectoria principal cuando el Administrador decide no confirmar los cambios realizados.

- **A-1.** Selecciona el botón [Cancelar] en la ventana de confirmación.
- **A-2.** Interrumpe la operación sin guardar los cambios realizados sobre el recinto seleccionado.
- **A-3.** Cierra la ventana de confirmación y mantiene al Administrador en la pantalla **UI22** "Panel de Gestión de Espacios Físicos", conservando la información original del recinto en la base de datos.

*Fin de la trayectoria.*


### Trayectoria alternativa B: Error de conexión con la base de datos

> **Condición:** Ocurre en los pasos 2 o 11 de la trayectoria principal cuando el sistema presenta una falla de conexión con la base de datos al consultar o actualizar la información de los espacios físicos.

- **B-1.** Detecta una falla de conexión con la base de datos al intentar recuperar o modificar la información de los recintos.
- **B-2.** Muestra el mensaje **MSG-E-18** "Error de conexión con la base de datos al cargar las tarjetas.", cuando la falla ocurre durante la consulta inicial, o el mensaje **MSG-E-08** "Error de conexión con la base de datos.", cuando ocurre durante la actualización del recinto.
- **B-3.** Impide continuar con la operación hasta que se restablezca la conexión, sin mostrar el cambio como exitoso.
- **B-4.** Mantiene al Administrador en la pantalla **UI22** "Panel de Gestión de Espacios Físicos", cuando esta se encuentre disponible, permitiéndole intentar nuevamente la operación después de consultar el estado actual del recinto.

*Fin de la trayectoria.*


### Trayectoria alternativa C: Edición de aforo máximo (retirada de interfaz en v2.1)

> **Condición:** En la interfaz vigente de **UI22** (`Gestion-Espacios.tsx`), la edición manual de aforo ya no está disponible.

- **C-1.** Los espacios Auditorio (`242`) y Sala 14 (`100`) mantienen sus aforos oficiales fijos, mientras que el aforo de cada laboratorio se recalcula automáticamente en `CU-36` al habilitar o inhabilitar equipos de cómputo (`PATCH /espacios/:id/equipos/:idEquipo/estado`).

*Fin de la trayectoria.*
