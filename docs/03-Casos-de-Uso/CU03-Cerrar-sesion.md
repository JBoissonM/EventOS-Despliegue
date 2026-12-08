---
caso_de_uso: "CU-03"
nombre: "Cerrar sesión"
actor: "Asistente, subdirección de servicios educativos, organizador, persona de logística o administrador (Cualquier usuario autenticado del sistema)."
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-03: Cerrar sesión

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:**

Permitir a cualquier usuario autenticado (asistente, subdirección de servicios educativos, organizador, persona de logística o administrador) finalizar de forma segura su sesión activa en el sistema.

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-03 Cerrar sesión** |
| **Autor** | Vargas Rodriguez Leonardo. |
| **Actor** | Asistente, subdirección de servicios educativos, organizador, persona de logística o administrador (Cualquier usuario autenticado del sistema). |
| **Propósito** | Permitir al actor finalizar su sesión de trabajo activa en la plataforma de forma segura. |
| **Entradas** | ID de la sesión del usuario autenticado. |
| **Salidas** | • Redirección directa a la pantalla **UI01** "Pantalla de Inicio de Sesión" (`/login`) tras limpiar la sesión en el cliente.<br>• Alerta de advertencia en `UI01` únicamente si falla la revocación del token en el servidor (`"No se pudo confirmar el cierre de sesión en el servidor"`). |
| **Precondiciones** | El actor debe de contar con una sesión activa e iniciada dentro del sistema. |
| **Postcondiciones** | Destrucción / Invalidación de la sesión: Se invoca `POST /auth/logout` para invalidar el token JWT activo en lista negra (`RNF-09`) y se limpia la sesión del cliente (`localStorage`). |
| **Errores** | Si la llamada `POST /auth/logout` al servidor falla, se limpia la sesión local de todos modos y se redirige a **UI01** con el estado `cierreSesionNoConfirmado` mostrando la advertencia correspondiente. |
| **Tipo** | Primario (Para todos los actores) |


### Trayectoria Principal

1. Selecciona la opción "Cerrar sesión" desde **UI28** "Perfil de Usuario" (`/perfil`), accesible desde la barra de navegación.
2. Ejecuta `POST /auth/logout` para invalidar el token de autenticación de la sesión activa en el servidor (sin ventana modal de confirmación previa). [Trayectoria A]
3. Limpia los datos de sesión en el cliente (`token` y `usuario`) y redirige automáticamente a la pantalla de inicio de sesión **UI01** (`/login`).

*Fin de la trayectoria.*


### Trayectoria alternativa A: Falla al invalidar token en el servidor.

> **Condición:** Ocurre en el Paso 2 si se pierde la conexión o falla la petición `POST /auth/logout` al procesar la salida.

- **A-1.** Detecta el fallo en la petición de cierre de sesión hacia el servidor.
- **A-2.** Limpia igualmente los credenciales locales del navegador para proteger el cliente y redirige a **UI01** (`/login`) pasando el estado de error de revocación.
- **A-3.** Muestra en **UI01** el aviso `"No se pudo confirmar el cierre de sesión en el servidor"` sobre la pantalla de inicio de sesión.

*Fin de la trayectoria.*
