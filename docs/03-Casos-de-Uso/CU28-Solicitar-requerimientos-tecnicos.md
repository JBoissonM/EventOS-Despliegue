---
caso_de_uso: "CU-28"
nombre: "Solicitar requerimientos técnicos (extend CU-26)"
actor: "Organizador"
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-28: Solicitar requerimientos técnicos (extend CU-26)

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:** Permite al solicitante u Organizador consultar en modo de solo lectura la disponibilidad real de equipos de cómputo del laboratorio asignado (totales, activos y fuera de servicio) antes o durante la gestión del evento. *(Nota v2.1: la captura manual de cantidad de computadoras requeridas fue retirada y sustituida por el diálogo informativo de solo lectura `SpaceRequerimentsDialog` y el control automático por cupo/inventario funcional).*

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-28 Consultar requerimientos y capacidad de laboratorio (extend CU-26)** |
| **Autor** | Arciniega Valdez Yair Emmanuel |
| **Actor** | Organizador / Solicitante |
| **Propósito** | Mostrar al Organizador o solicitante el estado real del inventario de cómputo del laboratorio (`GET /espacios/:id/equipos`) como referencia para definir el `cupoMaximo` (`RN-07`, `RN-18`). |
| **Entradas** | ID del recinto/laboratorio seleccionado (`2104`–`2107`). |
| **Salidas** | • Modal de solo lectura `"Ver detalles del laboratorio"` (`SpaceRequerimentsDialog`) integrado en **UI07**, **UI15** o **UI16**.<br>• Desglose de equipos totales, operativos e inhabilitados/mantenimiento del laboratorio.<br>• Retorno a **UI07**, **UI15** o **UI16** según el flujo origen. |
| **Precondiciones** | El usuario se encuentra en **UI07** "Formulario de Solicitud de Evento", **UI15** "Administración y Detalles del Evento" o **UI16** "Formulario de Modificación de Evento" sobre un subevento en laboratorio (`2104`–`2107`). |
| **Postcondiciones** | Consulta de solo lectura sin modificar la base de datos; el tope reservable del subevento se controla automáticamente con `min(cupoMaximo, equiposFuncionales)`. |
| **Errores** | Aviso de error en el modal si falla la consulta de equipos en `GET /espacios/:id/equipos`. |
| **Tipo** | Secundario consultivo para el Organizador / solicitante (`<<extend>>` de **CU-26**). |


### Trayectoria Principal

1. Desde **UI07**, **UI15** o **UI16**, el actor selecciona **"Ver detalles del laboratorio"** en el bloque de la actividad ubicada en un laboratorio de cómputo (`2104`–`2107`).
2. El sistema consulta `GET /espacios/:id/equipos` y abre el modal de solo lectura (`SpaceRequerimentsDialog`). [Trayectoria B]
3. Muestra la cantidad de equipos funcionales disponibles y fuera de servicio del laboratorio asignado (`UI23`).
4. El actor cierra el modal tras consultar la capacidad física y continúa configurando su evento o `cupoMaximo`. [Trayectoria A]

*Fin de la trayectoria.*


### Trayectoria alternativa A: Cerrar el modal informativo

> **Condición:** El Organizador cierra el modal después de revisar la información del laboratorio.

- **A-1.** Presiona [Cerrar] o fuera del diálogo modal.
- **A-2.** Permanece en **UI07**, **UI15** o **UI16** sin alterar datos.

*Fin de la trayectoria.*


### Trayectoria alternativa B: Error al consultar el inventario del laboratorio

> **Condición:** Falla la petición `GET /espacios/:id/equipos` al abrir el modal.

- **B-1.** Detecta error de respuesta o de conexión con el servidor.
- **B-2.** Muestra el aviso de error dentro del diálogo modal sin bloquear el resto del formulario.

*Fin de la trayectoria.*
