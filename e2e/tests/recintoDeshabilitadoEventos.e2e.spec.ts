import assert from "node:assert/strict";
import path from "node:path";
import { Builder, By, WebDriver, until } from "selenium-webdriver";
import chrome from "selenium-webdriver/chrome";
import { LoginPage } from "../pages/LoginPage";
import {
  API_URL,
  BASE_URL,
  connectTestDb,
} from "../utils/testEnv";

const CACHED_CHROMEDRIVER =
  "/home/efrainb/.cache/selenium/chromedriver/linux64/158.0.8127.36/chromedriver";

async function createFastChromeDriver(): Promise<WebDriver> {
  const options = new chrome.Options();
  options.setChromeBinaryPath(
    "/home/efrainb/.cache/selenium/chrome/linux64/158.0.8127.36/chrome",
  );
  options.addArguments("--window-size=1366,900");
  if (process.env.HEADLESS === "true") {
    options.addArguments("--headless=new", "--no-sandbox", "--disable-dev-shm-usage");
  }
  const service = new chrome.ServiceBuilder(CACHED_CHROMEDRIVER);
  return await new Builder()
    .forBrowser("chrome")
    .setChromeOptions(options)
    .setChromeService(service)
    .build();
}

async function loginApi(correo: string, contrasena: string): Promise<string> {
  const res = await fetch(`${API_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ correo, contrasena, captchaToken: "e2e-bypass" }),
  });
  assert.equal(res.ok, true, `Login API falló para ${correo}: ${res.status}`);
  const data: any = await res.json();
  return data.access_token;
}

async function runDisabledVenueEventsSuite(): Promise<void> {
  let driver: WebDriver | null = null;
  const db = await connectTestDb();

  const suffix = Date.now().toString().slice(-6);
  const approvedEventName = `Evento Aprobado Recinto ${suffix}`;
  const pendingEventName = `Evento Pendiente Recinto ${suffix}`;
  const createdEventIds: number[] = [];
  let targetRecintoId: number | null = null;
  let originalRecintoEstado: number | null = null;

  try {
    const orgToken = await loginApi("organizador@ipn.mx", "Admin123!");
    const subToken = await loginApi("subdireccion@ipn.mx", "Admin123!");
    const adminToken = await loginApi("admin@ipn.mx", "Admin123!");
    const userToken = await loginApi("estudiante@ipn.mx", "Admin123!");

    // Usar Sala 14 para no interferir con Auditorio/Labs (asegurando que arranque habilitada)
    await db.query(`UPDATE recinto SET "idEstadoRecinto" = 1 WHERE nombre ILIKE '%Sala 14%'`);
    await db.query(`DELETE FROM "bitacoraEvento" WHERE "idSubEvento" IN (SELECT se."idSubEvento" FROM "subEvento" se JOIN evento e ON e."idEvento" = se."idEvento" WHERE e.nombre LIKE 'Evento Aprobado Recinto %' OR e.nombre LIKE 'Evento Pendiente Recinto %')`);
    await db.query(`DELETE FROM "subEvento" WHERE "idEvento" IN (SELECT "idEvento" FROM evento WHERE nombre LIKE 'Evento Aprobado Recinto %' OR nombre LIKE 'Evento Pendiente Recinto %')`);
    await db.query(`DELETE FROM evento WHERE nombre LIKE 'Evento Aprobado Recinto %' OR nombre LIKE 'Evento Pendiente Recinto %'`);

    const recRes = await db.query(
      `SELECT "idRecinto", nombre, "idEstadoRecinto" FROM recinto WHERE nombre ILIKE '%Sala 14%' LIMIT 1`,
    );
    assert.equal(recRes.rows.length, 1, "No se encontró Sala 14");
    targetRecintoId = Number(recRes.rows[0].idRecinto);
    originalRecintoEstado = Number(recRes.rows[0].idEstadoRecinto);

    const posterBytes = await Bun.file(
      path.resolve(__dirname, "../fixtures/poster.jpg"),
    ).arrayBuffer();

    const createEvent = async (
      nombre: string,
      fecha: string,
      horaInicio: string,
      horaFin: string,
    ) => {
      const form = new FormData();
      form.append("nombre", nombre);
      form.append("descripcion", "Prueba de impacto al deshabilitar recinto.");
      form.append("justificacion", "Validar comportamiento de eventos existentes.");
      form.append("idAlcance", "1"); // Público
      form.append(
        "poster",
        new Blob([posterBytes], { type: "image/jpeg" }),
        "poster.jpg",
      );
      form.append(
        "subeventos",
        JSON.stringify([
          {
            nombre: `${nombre} - Sesion`,
            descripcion: "Sesion de prueba",
            idRecinto: targetRecintoId,
            fecha,
            horaInicio,
            horaFin,
            idModalidadAcceso: 2, // REGISTRO_SIMPLE
          },
        ]),
      );
      const res = await fetch(`${API_URL}/solicitudes`, {
        method: "POST",
        headers: { Authorization: `Bearer ${orgToken}` },
        body: form,
      });
      const text = await res.text();
      assert.equal(res.ok, true, `Crear evento '${nombre}' falló: ${res.status} ${text}`);
      const json: any = JSON.parse(text);
      const evId = Number(json.idEvento ?? json.evento?.idEvento);
      createdEventIds.push(evId);
      return evId;
    };

    // 1. Crear 2 eventos con el recinto HABILITADO: uno APROBADO y otro PENDIENTE
    console.log("Paso 1: Creando evento aprobado y evento pendiente en Sala 14 habilitada...");
    const approvedId = await createEvent(approvedEventName, "2026-12-17", "10:00", "11:30");
    const pendingId = await createEvent(pendingEventName, "2026-12-18", "10:00", "11:30");

    const aprRes = await fetch(`${API_URL}/solicitudes/${approvedId}/aprobar`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${subToken}` },
    });
    assert.equal(aprRes.ok, true, `Aprobar evento falló: ${aprRes.status}`);

    const subRow = await db.query(
      `SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1 LIMIT 1`,
      [approvedId],
    );
    const approvedSubId = Number(subRow.rows[0].idSubEvento);
    console.log(`  ✓ Eventos creados: aprobado=${approvedId} (sub=${approvedSubId}), pendiente=${pendingId}`);

    // 1.5. Asistente reserva boleto ANTES de inhabilitar el recinto para comprobar cancelación automática de boletos
    const preReserveRes = await fetch(`${API_URL}/reservations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ idSubEvento: approvedSubId }),
    });
    assert.equal(preReserveRes.ok, true, `Reserva previa falló: ${preReserveRes.status} ${await preReserveRes.text()}`);
    console.log("  ✓ Boleto reservado previo a inhabilitar el recinto");

    // 2. Administrador deshabilita el recinto (INHABILITADO = 2)
    console.log("Paso 2: Admin deshabilita Sala 14 (idEstadoRecinto = 2)...");
    const disableRes = await fetch(`${API_URL}/espacios/${targetRecintoId}/estado`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ idEstadoRecinto: 2 }), // EstadoRecinto.INHABILITADO
    });
    const disableTxt = await disableRes.text();
    assert.equal(disableRes.ok, true, `Deshabilitar recinto falló: ${disableRes.status} ${disableTxt}`);
    const disableBody = JSON.parse(disableTxt);
    assert.equal(
      Number(disableBody.eventosCancelados) >= 2,
      true,
      `Se esperaban al menos 2 eventos cancelados, se obtuvo: ${disableTxt}`,
    );
    console.log(`  ✓ Recinto deshabilitado (estado=2, eventosCancelados=${disableBody.eventosCancelados})`);

    // 3. Verificar que el evento cancelado ya NO aparece en la Cartelera pública
    console.log("Paso 3: Verificando que el evento cancelado desaparece de la Cartelera...");
    const carteleraRes = await fetch(`${API_URL}/eventos`);
    assert.equal(carteleraRes.ok, true);
    const cartelera: any[] = await carteleraRes.json();
    const visibleInCartelera = cartelera.some((e) => Number(e.idEvento) === approvedId);
    console.log(`  - ¿Sigue visible en Cartelera (GET /eventos)? -> ${visibleInCartelera}`);
    assert.equal(visibleInCartelera, false, "El evento cancelado por recinto inhabilitado no debe aparecer en cartelera");

    const detalleRes = await fetch(`${API_URL}/eventos/${approvedId}`);
    console.log(`  - GET /eventos/${approvedId} status -> ${detalleRes.status}`);

    // 4. Verificar si un asistente puede RESERVAR en el evento ya aprobado con recinto deshabilitado
    console.log("Paso 4: Probando reserva de boleto en evento aprobado con recinto deshabilitado...");
    const reserveRes = await fetch(`${API_URL}/reservations`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${userToken}`,
      },
      body: JSON.stringify({ idSubEvento: approvedSubId }),
    });
    const reserveTxt = await reserveRes.text();
    console.log(`  - POST /reservations -> ${reserveRes.status} ${reserveTxt}`);
    assert.equal(reserveRes.status, 409, "No debe permitir reservar en recinto deshabilitado");

    // 5. Verificar que Subdirección NO puede aprobar el evento PENDIENTE cuyo recinto ya está deshabilitado
    console.log("Paso 5: Probando aprobación de solicitud pendiente cuyo recinto ya fue deshabilitado...");
    const aprPendingRes = await fetch(`${API_URL}/solicitudes/${pendingId}/aprobar`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${subToken}` },
    });
    const aprPendingTxt = await aprPendingRes.text();
    console.log(`  - PATCH /solicitudes/${pendingId}/aprobar -> ${aprPendingRes.status} ${aprPendingTxt}`);
    assert.equal(aprPendingRes.status, 409, "No debe permitir aprobar una solicitud cuyo recinto fue deshabilitado");

    // 6. Verificar que NO deja crear NUEVAS solicitudes en el recinto deshabilitado
    console.log("Paso 6: Probando crear NUEVA solicitud en recinto deshabilitado...");
    const formNew = new FormData();
    formNew.append("nombre", `Evento Nuevo Bloqueado ${suffix}`);
    formNew.append("descripcion", "Intento en recinto deshabilitado.");
    formNew.append("justificacion", "Debe bloquearse por recinto inhabilitado.");
    formNew.append("idAlcance", "1");
    formNew.append("poster", new Blob([posterBytes], { type: "image/jpeg" }), "poster.jpg");
    formNew.append(
      "subeventos",
      JSON.stringify([
        {
          nombre: "Sesion bloqueada",
          descripcion: "Sesion de prueba",
          idRecinto: targetRecintoId,
          fecha: "2026-12-19",
          horaInicio: "12:00",
          horaFin: "13:30",
          idModalidadAcceso: 2,
        },
      ]),
    );
    const newReqRes = await fetch(`${API_URL}/solicitudes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgToken}` },
      body: formNew,
    });
    const newReqTxt = await newReqRes.text();
    console.log(`  - POST /solicitudes (nuevo evento) -> ${newReqRes.status} ${newReqTxt}`);
    assert.equal(newReqRes.ok, false, "No debería permitir crear un evento nuevo en recinto deshabilitado");

    // 7. Verificar en UI (Chrome): Cartelera + Detalles del evento aprobado
    console.log("Paso 7: Verificando en navegador (UI04 y UI05) cómo ve el usuario el evento aprobado...");
    driver = await createFastChromeDriver();
    const loginPage = new LoginPage(driver);
    await loginPage.login("estudiante@ipn.mx", "Admin123!");
    await driver.wait(until.urlContains("/menu-asistente"), 10000);

    await driver.get(`${BASE_URL}/eventos/${approvedId}`);
    await driver.sleep(1500);
    const uiBody = await driver.findElement(By.css("body")).getText();
    console.log(`  - Pantalla UI05 (/eventos/${approvedId}):\n${uiBody.slice(0, 400)}`);

    // Verificar estado en BD de ambos eventos y del boleto tras deshabilitar recinto
    const dbEvents = await db.query(
      `SELECT "idEvento", nombre, "idEstadoEvento" FROM evento WHERE "idEvento" = ANY($1::int[])`,
      [createdEventIds],
    );
    console.log("  - Estado final en BD:", dbEvents.rows);
    for (const row of dbEvents.rows) {
      assert.equal(
        Number(row.idEstadoEvento),
        4,
        `El evento ${row.idEvento} debió quedar en EstadoEvento.CANCELADO (4)`,
      );
    }

    const dbBoletos = await db.query(
      `SELECT b."idBoleto", b."idEstadoBoleto"
       FROM "boleto" b
       INNER JOIN "asistenteEvento" ae ON ae."idBoleto" = b."idBoleto"
       WHERE ae."idSubEvento" = $1`,
      [approvedSubId],
    );
    assert.equal(dbBoletos.rows.length > 0, true, "Debía existir el boleto previo reservado");
    for (const b of dbBoletos.rows) {
      assert.equal(
        Number(b.idEstadoBoleto),
        3,
        `El boleto ${b.idBoleto} debió quedar en EstadoBoleto.CANCELADO (3)`,
      );
    }
    console.log("  ✓ Todos los eventos y boletos afectados quedaron CANCELADOS en BD");
    console.log("\nDISABLED VENUE IMPACT SUITE COMPLETED!");
  } finally {
    try {
      if (targetRecintoId && originalRecintoEstado !== null) {
        await db.query(
          `UPDATE recinto SET "idEstadoRecinto" = $1 WHERE "idRecinto" = $2`,
          [originalRecintoEstado, targetRecintoId],
        );
      }
      if (createdEventIds.length > 0) {
        await db.query(
          `DELETE FROM "asistenteEvento" WHERE "idSubEvento" IN (SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = ANY($1::int[]))`,
          [createdEventIds],
        );
        await db.query(
          `DELETE FROM "bitacoraEvento" WHERE "idSubEvento" IN (SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = ANY($1::int[]))`,
          [createdEventIds],
        );
        await db.query(
          `DELETE FROM "subEvento" WHERE "idEvento" = ANY($1::int[])`,
          [createdEventIds],
        );
        await db.query(
          `DELETE FROM evento WHERE "idEvento" = ANY($1::int[])`,
          [createdEventIds],
        );
      }
    } catch {
      // ignore cleanup
    }
    await db.end();
    if (driver) await driver.quit();
  }
}

runDisabledVenueEventsSuite().catch((err) => {
  console.error("\nDisabled Venue Events suite failed:", err);
  process.exit(1);
});
