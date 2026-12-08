---
caso_de_uso: "CU-10"
nombre: "Agregar ponente (extend de CU-08)"
actor: "Subdirección de Servicios Educativos."
proyecto: "EventOS"
version: "2.1"
tags:
  - caso-de-uso
  - ads
  - eventos
---

# CU-10: Agregar ponente (extend de CU-08)

> [!NOTE] Navegación
> - [Índice de Casos de Uso](./00-Indice-Casos-de-Uso.md)
> - [Requerimientos y Reglas de Negocio](../01-Requerimientos-y-Reglas-de-Negocio.md)
> - [Catálogos de Pantallas y Mensajes](../02-Actores-y-Catalogos.md)

**Resumen:** Permitir al personal de Subdirección de Servicios Educativos agregar uno o más ponentes a un evento previamente aprobado, mediante el registro de su información personal y los datos relacionados con su participación, garantizando que los ponentes queden correctamente vinculados al evento seleccionado.

**Descripción:**

| Atributo | Especificación |
| :--- | :--- |
| **Caso de uso** | **CU-10 Agregar ponente (extend de CU-08)** |
| **Autor** | Vargas Rodriguez Leonardo |
| **Actor** | Organizador (en eventos propios; Subdirección cuando solicita/administra los propios). |
| **Propósito** | Permitir registrar, actualizar y asociar ponentes a una actividad o subevento dentro de la edición del evento en `UI16`. |
| **Entradas** | • ID del usuario autenticado, obtenido de la sesión activa.<br>• ID del evento y subevento seleccionado.<br>• `"Nombre del ponente"` (campo único en el modal de `UI16`, hasta 150 caracteres en frontend; el cliente lo separa por espacios en `nombre`, `apellidoPa` y `apellidoMa`, con máximo de 50 caracteres por parte en backend).<br>• Correo electrónico opcional en la capa de API (`correo`, validado únicamente si no está vacío). |
| **Salidas** | • Sección y modal `ModalPonentes` integrado en **UI16** (`EditarEvento.tsx`, por subevento).<br>• Persistencia de la lista de ponentes al guardar los cambios generales (`PATCH /eventos/:idEvento/info-general`).<br>• Actualización de la tabla de ponentes asociados al subevento. |
| **Precondiciones** | • El actor debe contar con una cuenta registrada y activa dentro de la plataforma.<br>• El actor debe haber iniciado sesión correctamente mediante el CU-01 "Iniciar Sesión".<br>• El actor debe administrar el evento desde **UI15** / **UI16** (`CU-24` / `CU-26`).<br>• El evento debe encontrarse habilitado (no cancelado ni rechazado). |
| **Postcondiciones** | • La lista de ponentes del subevento queda sincronizada en la base de datos (`ponente`) al confirmar el guardado en `UI16`.<br>• El evento conserva su estado vigente (`Aprobado` o `En Proceso`), sin modificar su fecha, horario o recinto asignado.<br>• Si el actor cancela la operación en el modal antes de guardar los cambios generales, no se modifica la lista en base de datos.<br>• La sesión del actor permanece activa. |
| **Errores** | • Validación de campo obligatorio si se intenta agregar un ponente sin nombre.<br>• Error de validación HTTP 400 si alguna parte del nombre excede 50 caracteres o si la API recibe un correo inválido.<br>• Mensaje de error genérico o de conexión (`Error al conectar con el servidor`) si falla la operación en el backend. |
| **Tipo** | Secundario para el Organizador / Subdirección. Extiende la administración/edición del evento (`UI16`, **CU-26**). |


### Trayectoria Principal

1. Accede a la edición de una actividad o subevento en **UI16** (`EditarEvento.tsx`) desde **UI15** (`CU-24` / `CU-26`).
2. Selecciona la acción para gestionar o agregar ponentes y abre el modal de ponentes (`ModalPonentes`).
3. El sistema muestra la lista de ponentes temporales actuales y el campo `"Nombre del ponente"`.
4. Escribe el nombre del ponente en `"Nombre del ponente"` y lo añade a la lista temporal del modal; confirma el modal y pulsa guardar cambios generales en **UI16**. [Trayectoria D] [Trayectoria F]
5. Valida en frontend que el nombre no esté vacío y separa el texto por espacios en `nombre`, `apellidoPa` y `apellidoMa` (enviando `PATCH /eventos/:idEvento/info-general`). [Trayectoria C]
6. El backend valida los datos (`PonenteItemDto`) y reemplaza/persiste los ponentes asociados al `idSubEvento`. [Trayectoria A] [Trayectoria B]
7. Muestra la confirmación de guardado general en **UI16** y actualiza la tabla de ponentes de la actividad.

*Fin de la trayectoria.*


### Trayectoria alternativa A: Error de conexión con la base de datos

> **Condición:** Ocurre en los pasos 2, 6 u 7 de la trayectoria principal cuando el sistema no puede consultar o registrar correctamente la información debido a una falla de conexión con la base de datos.

- **A-1.** Detecta una falla de conexión con la base de datos al intentar consultar la información del evento, verificar la existencia del ponente o guardar los datos proporcionados.
- **A-2.** Muestra el mensaje **MSG-E-08** "Error de conexión con la base de datos.", notificando al actor que no fue posible completar o verificar la operación.
- **A-3.** Si el error ocurre antes de mostrar el formulario, mantiene al actor en la pantalla **UI13** "Panel de Eventos Aprobados". Si ocurre durante el registro, mantiene el formulario de ponentes en **UI16** "Formulario de Modificación de Evento", conservando los datos ingresados.
- **A-4.** Permite al actor intentar nuevamente la operación una vez restablecida la conexión, verificando previamente si el registro se completó para evitar duplicidades.

*Fin de la trayectoria.*


### Trayectoria alternativa B: Evento no encontrado o cancelado

> **Condición:** Ocurre en los pasos 2 o 7 de la trayectoria principal cuando el sistema identifica que el evento seleccionado no existe o ha sido cancelado.

- **B-1.** Detecta que el evento seleccionado no se encuentra disponible debido a que fue cancelado o no existe en la base de datos.
- **B-2.** Impide continuar con el registro del ponente para evitar asociaciones con eventos inexistentes o cancelados.
- **B-3.** Muestra el mensaje **MSG-E-06** "Evento no encontrado o cancelado.".
- **B-4.** Actualiza el listado de eventos aprobados y regresa al actor a la pantalla **UI13** "Panel de Eventos Aprobados".

*Fin de la trayectoria.*


### Trayectoria alternativa C: Evento no disponible para agregar ponentes

> **Condición:** Ocurre en los pasos 2 o 7 de la trayectoria principal cuando el sistema identifica que el evento seleccionado no se encuentra aprobado o ya ha concluido.

- **C-1.** Detecta que el evento seleccionado no cumple con las condiciones necesarias para registrar nuevos ponentes.
- **C-2.** Impide continuar con la operación para evitar modificaciones sobre eventos que no se encuentran habilitados para incorporar ponentes.
- **C-3.** Muestra el mensaje **MSG-E-35** "No es posible agregar ponentes a un evento que no se encuentra aprobado.", cuando el evento no tenga el estatus requerido, o el mensaje **MSG-E-01** "El evento ya ha concluido.", cuando el evento haya finalizado.
- **C-4.** Regresa al actor a la pantalla **UI13** "Panel de Eventos Aprobados", sin realizar modificaciones a la información del evento.

*Fin de la trayectoria.*


### Trayectoria alternativa C: Campos obligatorios incompletos

> **Condición:** Ocurre en el paso 5 cuando el actor intenta añadir un ponente con `"Nombre del ponente"` vacío o con solo espacios en blanco.

- **C-1.** Detecta que el campo `"Nombre del ponente"` se encuentra vacío.
- **C-2.** Impide añadir el registro vacío a la lista del modal y mantiene el foco en el formulario de **UI16**.

*Fin de la trayectoria.*


### Trayectoria alternativa D: Correo electrónico opcional en capa API

> **Condición:** En la interfaz vigente de **UI16** (`ModalPonentes`), el campo de correo electrónico ya no se solicita al usuario (`correo` se envía vacío por defecto).

- **D-1.** En la API (`PonenteItemDto`), si un cliente envía un `correo` no vacío con formato inválido, responde HTTP 400. En uso normal desde `UI16`, únicamente se captura `"Nombre del ponente"`.

*Fin de la trayectoria.*


### Trayectoria alternativa E: Ponente duplicado en la lista del subevento

> **Condición:** El actor intenta agregar en el modal un nombre idéntico al de un ponente ya presente en la lista del subevento.

- **E-1.** Permite editar o retirar el elemento desde la tabla de ponentes de **UI16** antes de confirmar el guardado en la base de datos.

*Fin de la trayectoria.*


### Trayectoria alternativa F: Cancelar el registro del ponente

> **Condición:** Ocurre en el paso 4 de la trayectoria principal cuando el actor decide abandonar el modal sin confirmar la modificación.

- **F-1.** Cierra el modal o sale de **UI16** sin guardar cambios generales.
- **F-2.** Descarta los cambios temporales de ponentes sin modificar los registros asociados en base de datos.

*Fin de la trayectoria.*
