---
caso_de_uso: "CU-06"
nombre: "Consultar solicitudes de eventos"
actor: "Subdirección de Servicios Educativo"
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-06: Consultar solicitudes de eventos

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:** Permitir al personal de Subdirección de Servicios Educativos consultar el listado de solicitudes de eventos que se encuentran pendientes de aprobación dentro de la plataforma, con la finalidad de conocer los eventos que requieren ser evaluados.

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-06 Consultar solicitudes de eventos** |
| **Autor** | Marcial Jiménez Victor Ariel. |
| **Actor** | Subdirección de Servicios Educativo |
| **Propósito** | Permitir al personal de Subdirección de Servicios Educativos consultar las solicitudes de eventos pendientes de aprobación, facilitando la identificación y selección de aquellas que requieren una evaluación. |
| **Entradas** | • ID del usuario autenticado, obtenido de la sesión activa.<br>• Solicitud de consulta de eventos pendientes de aprobación.<br>• ID de la solicitud del evento seleccionado (opcional, para ejecutar el CU-07). |
| **Salidas** | • Pantalla **UI11** "Panel de Solicitudes Pendientes" (con paginación de 10 solicitudes por página, buscador y filtros por prioridad, tipo, alcance, espacio y fecha).<br>• Listado de solicitudes de eventos con estatus "Pendiente de aprobación" y modificaciones logísticas pendientes, mostrando la información general de cada solicitud.<br>• Mensaje informativo **MSG-I-01** "No hay solicitudes pendientes de aprobación en este momento.", cuando no existan solicitudes que cumplan con el criterio de consulta. |
| **Precondiciones** | • El actor debe contar con una cuenta registrada y activa dentro de la plataforma.<br>• El actor debe haber iniciado sesión correctamente mediante el CU-01 "Iniciar Sesión".<br>• El actor debe tener asignado el rol de Subdirección de Servicios Educativos. |
| **Postcondiciones** | • El sistema muestra el listado de solicitudes de eventos pendientes de aprobación o notifica que no existen solicitudes disponibles.<br>• El actor puede seleccionar una solicitud para consultar su información detallada mediante el CU-07 "Consultar datos de un evento" y aprobarla o rechazarla.<br>• La sesión del actor permanece activa.<br>• La consulta del listado no modifica los registros. |
| **Errores** | Se mostrará el mensaje **MSG-E-08** "Error de conexión con la base de datos.", cuando el sistema no pueda recuperar el listado de solicitudes debido a una falla de conexión. |
| **Tipo** | Primario para el actor Subdirección de Servicios Educativos. |


### Trayectoria Principal

1. Selecciona la opción "Consultar solicitudes de eventos" desde la pantalla UI25 "Menú Principal de Subdirección".
2. Consulta en la base de datos las solicitudes de eventos que se encuentran registradas con el estatus "Pendiente de aprobación". [Trayectoria B]
3. Verifica la existencia de solicitudes de eventos pendientes de aprobación. [Trayectoria A]
4. Muestra la pantalla **UI11** "Panel de Solicitudes Pendientes", presentando el listado de solicitudes encontradas con su información general, destacando en primer lugar con un distintivo visual aquellas catalogadas con prioridad urgente (`esUrgente = true`).
5. Visualiza el listado de solicitudes pendientes de aprobación y puede seleccionar una solicitud específica para consultar su información detallada. [Trayectoria C]

*Fin de la trayectoria.*


### Trayectoria alternativa A: Sin solicitudes pendientes de aprobación

> **Condición**: Ocurre en el paso 3 de la trayectoria principal cuando el sistema determina que no existen solicitudes de eventos con el estatus "Pendiente de aprobación".

- **A-1.** Identifica que la consulta no ha devuelto solicitudes de eventos pendientes de aprobación.
- **A-2.** Muestra la pantalla **UI11** "Panel de Solicitudes Pendientes" sin registros y presenta el mensaje **MSG-I-01** "No hay solicitudes pendientes de aprobación en este momento.".
- **A-3.** Visualiza el mensaje informativo y finaliza la consulta.

*Fin de la trayectoria.*


### Trayectoria alternativa B: Error de conexión con la base de datos

> **Condición:** Ocurre en el paso 2 de la trayectoria principal cuando el sistema no puede recuperar las solicitudes de eventos pendientes de aprobación debido a una falla de conexión con la base de datos.

- **B-1.** Detecta una falla de conexión con la base de datos al intentar recuperar las solicitudes de eventos pendientes de aprobación.
- **B-2.** Muestra el mensaje **MSG-E-08** "Error de conexión con la base de datos.", notificando al actor que no fue posible completar la consulta.
- **B-3.** Mantiene al actor en la pantalla UI25 "Menú Principal de Subdirección", permitiéndole intentar realizar nuevamente la consulta.

*Fin de la trayectoria.*


### Trayectoria alternativa C: Consultar datos de una solicitud específica

> **Condición:** Ocurre en el paso 5 de la trayectoria principal cuando el actor selecciona una solicitud de evento específica del listado para consultar su información detallada.

- **C-1.** Selecciona una solicitud de evento del listado mostrado en la pantalla **UI11** "Panel de Solicitudes Pendientes".
- **C-2.** Obtiene el identificador de la solicitud seleccionada y ejecuta el CU-07 "Consultar datos de un evento", correspondiente a la relación `<<extend>>` establecida en el diagrama.
- **C-3.** Muestra la pantalla **UI12** "Detalles del Evento para Evaluación", conforme a la trayectoria definida en el CU-07.
- *----- Continúa la ejecución del CU-07 "Consultar datos de un evento".*
