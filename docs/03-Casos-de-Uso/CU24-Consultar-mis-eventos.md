---
caso_de_uso: "CU-24"
nombre: "Consultar mis eventos"
actor: "Organizador"
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-24: Consultar mis eventos

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:**

Permite al Organizador visualizar el listado y los detalles específicos de los eventos que están bajo su administración. Esta pantalla actúa como el panel central para gestionar en su totalidad sus eventos.

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-24 Consultar mis eventos** |
| **Autor** | Jorge Eduardo Boisson Martínez |
| **Actor** | Organizador |
| **Propósito** | Listar los eventos creados por el usuario y servir como punto de partida para consultar su estado, modificar sus especificaciones, cancelarlos y/o gestionar invitados en eventos privados (`UI14`, `UI15`). |
| **Entradas** | Criterios de filtrado. Seleccionar un evento específico de la lista. |
| **Salidas** | Listado en pantalla de los eventos (`UI14`). Vista `UI15` "Administración y Detalles del Evento" (único en `AdministracionEvento.tsx` o multi-actividad en `AdministrarEventoConSubeventos.tsx`), mostrando estado, recinto, horario, `cupoMaximo` y aforo efectivo `min(cupoMaximo, aforoRecinto)`, alcance, póster, consulta de equipos de laboratorio (`CU-28`), personal de logística **por evento** (y en eventos únicos/subevento: ponentes e invitados por subevento), además de métricas de **Inscritos** —todo registro activo incluyendo *Registro simple sin QR*— e **Ingresados** —asistencia validada mediante `CU-23` en modalidades con boleto QR—. |
| **Precondiciones** | El usuario debe haber registrado exitosamente al menos una solicitud de evento para poseer los privilegios de Organizador **RN-02**. |
| **Postcondiciones** | No se alteran registros de la base de datos (solo lectura). |
| **Errores** | Se mostrará en pantalla el mensaje **MSG-E-08** "Error de conexión con la base de datos”. |
| **Tipo** | Primario |


### Trayectoria Principal

1. Selecciona la opción “Consultar mis eventos” desde la pantalla **UI03** Menú Principal del Asistente.
2. Verifica en la base de datos qué eventos están vinculados exclusivamente a la cuenta de usuario actual. [Trayectoria B]
3. Despliega el listado de eventos, mostrando un resumen de cada uno (nombre, estado de aprobación, fecha y recinto) en la pantalla **UI14** Panel Consultar Mis Eventos. [Trayectoria A]
4. Selecciona un evento específico del listado para consultar su información a detalle.
5. Muestra en **UI15** la información del evento seleccionado: para eventos de una sola actividad muestra directamente descripción, personal de logística del evento, alcance, póster, ponentes, lugar, horario, modalidad de acceso, fecha, `cupoMaximo` frente al aforo físico (`242`/`100`/`36`) y conteo de **Inscritos** e **Ingresados**; para eventos multi-actividad redirige al panel multi-subevento (`AdministrarEventoConSubeventos.tsx`) con la gestión general de logística **por evento** y el acceso individual a cada subevento (`UI15` / `UI16` por subevento para ponentes e invitados privados). Muestra la hora en formato de 24 horas y zona horaria CDMX (**RNF-10**).
6. Habilita los accesos hacia los flujos extendidos del evento en **UI15** / **UI16** / **UI27**: editar evento/logística (`CU-25`, `CU-26`, `CU-27`), consultar disponibilidad de equipos de laboratorio en modo solo lectura (`CU-28`), cancelar evento propio (`CU-29`), invitar asistentes por subevento en eventos privados (`CU-30`) y gestionar personal de logística a nivel de evento (`CU-31`, `CU-32`).

*Fin de la trayectoria.*


### Trayectoria alternativa A:

> **Condición:** Uso de filtros de búsqueda para localizar un evento.

- **A-1.** Ingresa criterios de búsqueda.
- **A-2.** Filtra los resultados en tiempo real y actualiza la vista mostrando únicamente los eventos administrados por el Organizador que coinciden con los criterios ingresados.
- **A-3.** Continúa en el paso 4 de la trayectoria principal.

*Fin de la trayectoria.*


### Trayectoria alternativa B:

> **Condición:** El sistema pierde conexión o agota el tiempo de respuesta al intentar consultar la base de datos.

- **B-1.** Detecta una interrupción o error de conexión al intentar recuperar los datos de los eventos.
- **B-2.** Muestra en pantalla el mensaje **MSG-E-08**: "Error de conexión con la base de datos.".
- **B-3.** Mantiene al usuario en la pantalla actual (o lo regresa al menú anterior) habilitando la opción de reintentar.

*Fin de la trayectoria.*
