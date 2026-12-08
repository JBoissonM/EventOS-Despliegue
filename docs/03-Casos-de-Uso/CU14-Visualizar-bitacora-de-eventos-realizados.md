---
caso_de_uso: "CU-14"
nombre: "Visualizar historial / reservas en Mis Boletos"
actor: "Asistente."
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-14: Visualizar historial y reservas en Mis Boletos

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:**

Permite al usuario (Asistente) consultar sus reservas y boletos generados en la plataforma desde **UI08** "Mis Boletos" (`/asistente/boletos`). *(Nota v2.1: no existe una bitácora dedicada de eventos concluidos con conteo de asistentes para el Asistente —esa bitácora corresponde a `/admin/bitacora` del Administrador—; el menú `UI03` enlaza directamente a `Mis boletos` y `Mis eventos`)*.

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-14 Visualizar historial y reservas en Mis Boletos (`CU-18`)** |
| **Autor** | Vargas Rodriguez Leonardo. |
| **Actor** | Asistente. |
| **Propósito** | Permitir al usuario consultar sus reservaciones activas, ingresadas o canceladas dentro del sistema desde **UI08**. |
| **Entradas** | ID del usuario autenticado; búsqueda por nombre y filtros opcionales de periodo de fecha, espacio físico y estado (`Activo`, `Ingresado`, `Cancelado`). |
| **Salidas** | Vista **UI08** "Mis Boletos" (`/asistente/boletos`), mostrando nombre del evento/actividad, fecha, horario, recinto y estado del boleto.<br>Estado vacío `"No tienes boletos"` (`"Explora la cartelera para reservar tu lugar."`) con botón **[Ver cartelera]** (`/asistente/cartelera`) cuando el usuario no cuente con boletos registrados. |
| **Precondiciones** | El usuario debe de haber iniciado sesión en el sistema. |
| **Postcondiciones** | Sin cambios en el estado del sistema: al ser una consulta de solo lectura en `UI08`, la base de datos no sufre modificaciones. |
| **Errores** | Si falla la consulta de boletos o la conexión con el servidor, muestra el aviso de error correspondiente en **UI08** con opción de reintentar. |
| **Tipo** | Primario (consolidado dentro de **UI08** / **CU-18**) |


### Trayectoria Principal

1. Selecciona la opción **"Mis boletos"** (o **"Ver mis boletos"**) desde **UI03** `/menu-asistente` o desde la barra de navegación.
2. Accede a **UI08** `/asistente/boletos` ("Mis Boletos") y consulta en la base de datos los boletos y reservas asociados al usuario. [Trayectoria A] [Trayectoria B]
3. Despliega los registros encontrados incluyendo estados `Activo`, `Ingresado` (eventos asistidos) y `Cancelado`, con buscador y filtros de fecha, espacio y estado.
4. Visualiza la información de sus boletos e historial de participación en **UI08** y finaliza la consulta.

*Fin de la trayectoria.*


### Trayectoria alternativa A: Sin boletos o reservas registradas

> **Condición:** Ocurre en el Paso 2 si el usuario aún no cuenta con boletos ni reservaciones asociadas a su cuenta.

- **A-1.** Detecta que la consulta devuelve cero boletos en `/asistente/boletos`.
- **A-2.** Muestra en **UI08** el estado vacío con el título `"No tienes boletos"`, la leyenda `"Explora la cartelera para reservar tu lugar."` y el botón **[Ver cartelera]** (`/asistente/cartelera`), además del enlace superior `"Volver al menú principal"` hacia **UI03** (`/menu-asistente`).
- **A-3.** Selecciona **[Ver cartelera]** o **"Volver al menú principal"**.
- **A-4.** Redirige al actor a la cartelera o a **UI03** según su elección.

*Fin de la trayectoria.*


### Trayectoria alternativa B: Error de conexión al consultar Mis Boletos

> **Condición:** Ocurre en el Paso 2 si falla la comunicación con el servidor al cargar `/asistente/boletos`.

- **B-1.** Detecta un error de red o respuesta fallida al consultar `GET /reservations/mis-boletos`.
- **B-2.** Muestra el aviso de error en **UI08** habilitando la opción de reintentar o regresar a **UI03**.

*Fin de la trayectoria.*
