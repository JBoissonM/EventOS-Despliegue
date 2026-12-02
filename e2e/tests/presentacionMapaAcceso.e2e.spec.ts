import assert from "node:assert/strict";
import path from "node:path";
import { By, WebDriver, until } from "selenium-webdriver";
import { LoginPage } from "../pages/LoginPage";
import { MyTicketsPage } from "../pages/MyTicketsPage";
import { TicketReservationPage } from "../pages/TicketReservationPage";
import {
  API_URL,
  BASE_URL,
  connectTestDb,
  createChromeDriver,
} from "../utils/testEnv";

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

async function clearSession(driver: WebDriver): Promise<void> {
  const url = await driver.getCurrentUrl();
  if (url.startsWith("http")) {
    await driver.executeScript(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
  }
}

async function runPresentationFlowSuite(): Promise<void> {
  const driverUser1: WebDriver = await createChromeDriver();
  const driverUser2: WebDriver = await createChromeDriver();
  const db = await connectTestDb();

  const suffix = Date.now().toString().slice(-6);
  const eventTitle = `Evento Presentacion Mapa ${suffix}`;
  const sala14SubTitle = `Actividad Sala 14 Sin QR ${suffix}`;
  const auditorioSubTitle = `Actividad Auditorio Mapa ${suffix}`;
  const internalUser2Email = `pres.interno2.${suffix}@alumno.ipn.mx`;

  let createdEventId: number | null = null;
  let sala14SubId: number | null = null;
  let auditorioSubId: number | null = null;

  try {
    // =========================================================================
    // SETUP: Crear evento multi-actividad (Sala 14 Registro Simple + Auditorio QR Mapa),
    //        aprobarlo con Subdirección y asignar logistica1@ipn.mx
    // =========================================================================
    console.log("Setup: Creando evento multi-actividad con Sala 14 + Auditorio y logística...");
    const orgToken = await loginApi("organizador@ipn.mx", "Admin123!");
    const subToken = await loginApi("subdireccion@ipn.mx", "Admin123!");

    // Buscar idRecinto de Sala 14 y Auditorio
    const recintosRes = await db.query(
      `SELECT "idRecinto", nombre FROM recinto WHERE nombre ILIKE '%Sala 14%' OR nombre ILIKE '%Auditorio%'`,
    );
    const sala14Row = recintosRes.rows.find((r: any) =>
      String(r.nombre).toLowerCase().includes("sala 14"),
    );
    const auditorioRow = recintosRes.rows.find((r: any) =>
      String(r.nombre).toLowerCase().includes("auditorio"),
    );
    assert.equal(Boolean(sala14Row && auditorioRow), true, "Faltan recintos Sala 14 / Auditorio en BD");

    // Limpiar posibles restos de corridas anteriores
    await db.query(
      `DELETE FROM "bitacoraEvento" WHERE "idSubEvento" IN (SELECT se."idSubEvento" FROM "subEvento" se JOIN evento e ON e."idEvento" = se."idEvento" WHERE e.nombre LIKE 'Evento Presentacion Mapa %')`,
    );
    await db.query(
      `DELETE FROM "asistenteEvento" WHERE "idSubEvento" IN (SELECT se."idSubEvento" FROM "subEvento" se JOIN evento e ON e."idEvento" = se."idEvento" WHERE e.nombre LIKE 'Evento Presentacion Mapa %')`,
    );
    await db.query(
      `DELETE FROM "eventoPersonalLogistica" WHERE "idEvento" IN (SELECT "idEvento" FROM evento WHERE nombre LIKE 'Evento Presentacion Mapa %')`,
    );
    await db.query(
      `DELETE FROM "subEvento" WHERE "idEvento" IN (SELECT "idEvento" FROM evento WHERE nombre LIKE 'Evento Presentacion Mapa %')`,
    );
    await db.query(
      `DELETE FROM evento WHERE nombre LIKE 'Evento Presentacion Mapa %'`,
    );

    const futureDate = "2026-12-18";

    const posterBytes = await Bun.file(path.resolve(__dirname, "../fixtures/poster.jpg")).arrayBuffer();
    const form = new FormData();
    form.append("nombre", eventTitle);
    form.append("descripcion", "Evento multiactividad para guion de presentacion.");
    form.append("justificacion", "Validar Sala 14 sin QR, Auditorio con mapa y escaner.");
    form.append("idAlcance", "1"); // Público
    form.append("poster", new Blob([posterBytes], { type: "image/jpeg" }), "poster.jpg");
    form.append(
      "subeventos",
      JSON.stringify([
        {
          nombre: sala14SubTitle,
          descripcion: "Actividad sin QR en Sala 14",
          idModalidadAcceso: 2, // REGISTRO_SIMPLE
          idRecinto: sala14Row.idRecinto,
          fecha: futureDate,
          horaInicio: "18:00",
          horaFin: "19:00",
        },
        {
          nombre: auditorioSubTitle,
          descripcion: "Actividad con mapa de asientos en Auditorio",
          idModalidadAcceso: 4, // QR_MAPA
          idRecinto: auditorioRow.idRecinto,
          fecha: futureDate,
          horaInicio: "19:30",
          horaFin: "20:30",
        },
      ]),
    );

    const createRes = await fetch(`${API_URL}/solicitudes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${orgToken}` },
      body: form,
    });
    const createText = await createRes.text();
    assert.equal(createRes.ok, true, `Fallo al crear evento: ${createRes.status} ${createText}`);
    const createData: any = JSON.parse(createText);
    createdEventId =
      createData.idEvento ??
      createData.evento?.idEvento ??
      createData.id ??
      null;
    assert.equal(
      Boolean(createdEventId),
      true,
      `Respuesta sin idEvento: ${createText}`,
    );

    const approveRes = await fetch(`${API_URL}/solicitudes/${createdEventId}/aprobar`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${subToken}` },
    });
    assert.equal(approveRes.ok, true, `Fallo al aprobar evento: ${approveRes.status}`);

    // Obtener IDs de subeventos
    const subsRes = await db.query(
      `SELECT "idSubEvento", nombre FROM "subEvento" WHERE "idEvento" = $1`,
      [createdEventId],
    );
    sala14SubId = subsRes.rows.find((s: any) => s.nombre === sala14SubTitle)?.idSubEvento;
    auditorioSubId = subsRes.rows.find((s: any) => s.nombre === auditorioSubTitle)?.idSubEvento;
    assert.equal(Boolean(sala14SubId && auditorioSubId), true);

    // Asignar logistica1@ipn.mx al evento
    const assignLogRes = await fetch(`${API_URL}/eventos/${createdEventId}/personal-logistica`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${orgToken}`,
      },
      body: JSON.stringify({ correo: "logistica1@ipn.mx" }),
    });
    assert.equal(assignLogRes.ok, true, `Fallo al asignar logística: ${assignLogRes.status}`);

    // Crear usuario interno 2 verificado para concurrencia en celular
    const hashRes = await db.query(
      `SELECT contrasena FROM usuario WHERE correo = 'estudiante@ipn.mx' LIMIT 1`,
    );
    await db.query(
      `INSERT INTO usuario (nombre, "apellidoPa", "apellidoMa", correo, contrasena, estatus, "esVerificado", "tipoCuenta", "esJefeAcademia")
       VALUES ('Concurrencia', 'Celular', 'Test', $1, $2, true, 'Verificado', 'Usuario Interno', false)`,
      [internalUser2Email, hashRes.rows[0].contrasena],
    );

    const loginPage1 = new LoginPage(driverUser1);
    const resPage1 = new TicketReservationPage(driverUser1);
    const ticketsPage1 = new MyTicketsPage(driverUser1);

    // =========================================================================
    // PASO 1: Usuario Interno verificado (estudiante@ipn.mx) abre Cartelera (UI04)
    //         y entra a Detalles del Evento (UI05)
    // =========================================================================
    console.log("Paso 1: Usuario interno entra a Cartelera (UI04) y abre detalles del evento (UI05)...");
    await loginPage1.login("estudiante@ipn.mx", "Admin123!");
    await driverUser1.wait(until.urlContains("/menu-asistente"), 10000);

    await driverUser1.get(`${BASE_URL}/asistente/cartelera`);
    const searchInput = await driverUser1.wait(
      until.elementLocated(By.css("input[type='search'], input[placeholder*='Buscar']")),
      8000,
    );
    await searchInput.clear();
    await searchInput.sendKeys(eventTitle);
    const cardLink = await driverUser1.wait(
      until.elementLocated(
        By.xpath(`//article[.//h2[contains(normalize-space(), ${JSON.stringify(eventTitle)})] or .//h3[contains(normalize-space(), ${JSON.stringify(eventTitle)})]]//a[contains(normalize-space(), 'Ver detalles')]`),
      ),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", cardLink);
    await driverUser1.wait(until.urlContains(`/eventos/`), 8000);
    await resPage1.waitForEventDetails(eventTitle);
    console.log("  ✓ Paso 1 OK");

    // =========================================================================
    // PASO 2: Entra a Sala 14 (Registro simple sin QR), reserva y valida modal
    //         "Reservación confirmada" sin QR
    // =========================================================================
    console.log("Paso 2: Reserva Sala 14 (Registro simple sin QR) y valida modal sin QR...");
    const sala14Link = await driverUser1.wait(
      until.elementLocated(
        By.xpath(`//a[contains(@href, '/actividades/${sala14SubId}')]`),
      ),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", sala14Link);

    await driverUser1.wait(until.urlContains(`/actividades/${sala14SubId}`), 8000);
    const reserveLink1 = await driverUser1.wait(
      until.elementLocated(By.xpath("//a[normalize-space()='Reservar lugar']")),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", reserveLink1);
    await driverUser1.wait(until.urlContains("/reservar"), 8000);
    await resPage1.waitForReservationPage();
    const autoReserveBtn = await driverUser1.wait(
      until.elementLocated(By.xpath("//main//button[normalize-space()='Reservar lugar']")),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", autoReserveBtn);
    const confirmBtn1 = await driverUser1.wait(
      until.elementLocated(By.xpath("//dialog[@open]//button[normalize-space()='Confirmar reservación']")),
      8000,
    );
    await driverUser1.executeScript("arguments[0].click();", confirmBtn1);
    try {
      await driverUser1.wait(
        until.elementLocated(
          By.xpath("//dialog[@open]//*[contains(normalize-space(), 'Asiento reservado') or contains(normalize-space(), 'Reservación confirmada')]"),
        ),
        20000,
      );
    } catch (e) {
      const txt = await driverUser1.findElement(By.css("body")).getText();
      throw new Error(`Fallo modal Sala 14 (${String(e)}). Pantalla:\n${txt.slice(0, 800)}`);
    }

    const noQrText = await driverUser1.wait(
      until.elementLocated(
        By.xpath("//dialog[@open]//*[contains(normalize-space(), 'Esta modalidad no genera código QR')]"),
      ),
      5000,
    );
    assert.equal(await noQrText.isDisplayed(), true);
    await resPage1.closeSuccessDialog();
    console.log("  ✓ Paso 2 OK");

    // =========================================================================
    // PASO 3 & 4: Regresa a detalles del evento, entra a Auditorio (QR con mapa),
    //             clic en Reservar lugar (UI06) y selecciona una butaca (hold 5 min)
    // =========================================================================
    console.log("Paso 3 y 4: Regresa al evento, abre Auditorio (UI06) y aparta butaca...");
    await driverUser1.get(`${BASE_URL}/eventos/${createdEventId}`);
    await resPage1.waitForEventDetails(eventTitle);

    const auditorioLink = await driverUser1.wait(
      until.elementLocated(
        By.xpath(`//a[contains(@href, '/actividades/${auditorioSubId}')]`),
      ),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", auditorioLink);

    await driverUser1.wait(until.urlContains(`/actividades/${auditorioSubId}`), 8000);
    const reserveLink2 = await driverUser1.wait(
      until.elementLocated(By.xpath("//a[normalize-space()='Reservar lugar']")),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", reserveLink2);
    await driverUser1.wait(until.urlContains("/reservar"), 8000);
    await resPage1.waitForReservationPage();

    // Esperar a que useSeatHold termine syncStatus === 'ready'
    await driverUser1.wait(async () => {
      const loadingHold = await driverUser1.findElements(
        By.xpath("//*[contains(normalize-space(), 'Comprobando si tienes un asiento apartado')]"),
      );
      return loadingHold.length === 0;
    }, 8000);

    const seatBtn = await driverUser1.wait(
      until.elementLocated(
        By.xpath("//section[@aria-label='Mapa de asientos']//button[contains(@aria-label, 'disponible') and not(@disabled)]"),
      ),
      8000,
    );
    const selectedSeat = (await seatBtn.getAttribute("aria-label")) || "butaca";
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", seatBtn);
    console.log(`  Asiento seleccionado y apartado: ${selectedSeat}`);

    // Esperar a que termine POST /reservations/holds y se habilite "Reservar asiento"
    const reserveSeatBtnReady = await driverUser1.wait(
      until.elementLocated(By.xpath("//button[normalize-space()='Reservar asiento']")),
      8000,
    );
    await driverUser1.wait(until.elementIsEnabled(reserveSeatBtnReady), 8000);

    // Verificar que se creó la retención en BD (apartado temporal)
    const holdDb = await db.query(
      `SELECT r."idRetencionAsiento", a.fila, a.numero
       FROM "retencionAsiento" r
       JOIN asiento a ON a."idAsiento" = r."idAsiento"
       WHERE r."idSubEvento" = $1 AND r."venceEn" > LOCALTIMESTAMP`,
      [auditorioSubId],
    );
    assert.equal(holdDb.rows.length, 1, "Debe existir 1 retención vigente en BD");
    const heldSeatLabel = `${holdDb.rows[0].fila}${holdDb.rows[0].numero}`;
    console.log(`  ✓ Paso 3 y 4 OK (Hold activo para ${heldSeatLabel})`);

    // =========================================================================
    // RUTA CONCURRENCIA (segundo navegador / celular): verifica estado "Apartado"
    // y bloqueo al intentar apartar el mismo asiento
    // =========================================================================
    console.log("Paso 4B (Concurrencia): Segundo usuario recarga mapa y valida 'Apartado' y bloqueo...");
    const loginPage2 = new LoginPage(driverUser2);
    await loginPage2.login(internalUser2Email, "Admin123!");
    await driverUser2.wait(until.urlContains("/menu-asistente"), 10000);

    await driverUser2.get(
      `${BASE_URL}/eventos/${createdEventId}/actividades/${auditorioSubId}/reservar`,
    );
    await driverUser2.wait(
      until.elementLocated(By.xpath("//section[@aria-label='Mapa de asientos']")),
      8000,
    );

    // Recargar para reflejar el hold al instante
    await driverUser2.navigate().refresh();
    await driverUser2.wait(
      until.elementLocated(By.xpath("//section[@aria-label='Mapa de asientos']")),
      8000,
    );

    // Verificar leyenda "Apartado" y botón con aria-label "apartado temporalmente"
    const heldSeatBtn2 = await driverUser2.wait(
      until.elementLocated(
        By.xpath(`//section[@aria-label='Mapa de asientos']//button[contains(@aria-label, 'apartado temporalmente')]`),
      ),
      8000,
    );
    assert.equal(await heldSeatBtn2.isDisplayed(), true);

    // Intentar apartar el mismo asiento por API (como si hiciera clic si estuviera habilitado) -> 409 ASIENTO_RETENIDO
    const user2Token = await loginApi(internalUser2Email, "Admin123!");
    const heldAsientoId = (
      await db.query(
        `SELECT "idAsiento" FROM "retencionAsiento" WHERE "idSubEvento" = $1 LIMIT 1`,
        [auditorioSubId],
      )
    ).rows[0].idAsiento;
    const conflictHoldRes = await fetch(`${API_URL}/reservations/holds`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${user2Token}`,
      },
      body: JSON.stringify({ idSubEvento: auditorioSubId, idAsiento: heldAsientoId }),
    });
    assert.equal(conflictHoldRes.status, 409, `Se esperaba 409 al intentar apartar asiento retenido, fue ${conflictHoldRes.status}`);
    console.log("  ✓ Paso 4B OK (Apartado visible y bloqueo 409 confirmado)");

    // =========================================================================
    // PASO 5: Usuario 1 confirma "Reservar asiento" -> modal "Asiento reservado"
    //         con QR -> "Ver código QR" (UI09) + "Mis Boletos" (UI08)
    // =========================================================================
    console.log("Paso 5: Usuario 1 confirma asiento, ve modal 'Asiento reservado', UI09 y Mis Boletos (UI08)...");
    const reserveSeatBtn = await driverUser1.wait(
      until.elementLocated(By.xpath("//button[normalize-space()='Reservar asiento']")),
      8000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", reserveSeatBtn);
    const confirmBtn2 = await driverUser1.wait(
      until.elementLocated(By.xpath("//dialog[@open]//button[normalize-space()='Confirmar reservación']")),
      8000,
    );
    await driverUser1.executeScript("arguments[0].click();", confirmBtn2);
    try {
      await driverUser1.wait(
        until.elementLocated(
          By.xpath("//dialog[@open]//*[contains(normalize-space(), 'Asiento reservado') or contains(normalize-space(), 'Reservación confirmada')]"),
        ),
        20000,
      );
    } catch (e) {
      const txt = await driverUser1.findElement(By.css("body")).getText();
      throw new Error(`Fallo modal Auditorio (${String(e)}). Pantalla:\n${txt.slice(0, 800)}`);
    }

    const viewQrBtn = await driverUser1.wait(
      until.elementLocated(By.xpath("//dialog[@open]//button[normalize-space()='Ver código QR']")),
      5000,
    );
    await driverUser1.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", viewQrBtn);
    await driverUser1.wait(until.urlContains("/asistente/boletos/"), 8000);
    const okDigitalTicket = await resPage1.waitForDigitalTicket(auditorioSubTitle);
    if (!okDigitalTicket) {
      const curUrl = await driverUser1.getCurrentUrl();
      const bodyTxt = await driverUser1.findElement(By.css("body")).getText();
      throw new Error(`Fallo UI09 en ${curUrl}. Pantalla:\n${bodyTxt.slice(0, 800)}`);
    }

    // Ir a Mis Boletos (UI08) para comprobar que aparecen ambos registros (Sala 14 y Auditorio)
    await ticketsPage1.open();
    const sala14Card = await driverUser1.wait(
      until.elementLocated(By.xpath(`//*[contains(normalize-space(), ${JSON.stringify(sala14SubTitle)})]`)),
      8000,
    );
    const auditorioCard = await driverUser1.wait(
      until.elementLocated(By.xpath(`//*[contains(normalize-space(), ${JSON.stringify(auditorioSubTitle)})]`)),
      8000,
    );
    assert.equal((await sala14Card.isDisplayed()) && (await auditorioCard.isDisplayed()), true);
    console.log("  ✓ Paso 5 OK");

    // =========================================================================
    // PASO 6 & 7: Logística (logistica1@ipn.mx) abre Control de Acceso / Escáner (UI19),
    //             escanea QR -> "Acceso Válido" + Aforo Actual, luego re-escanea -> "Acceso Denegado"
    // =========================================================================
    console.log("Paso 6 y 7: Logística abre UI19, escanea QR (Acceso Válido + Aforo) y re-escanea (Acceso Denegado)...");
    const qrTokenRow = await db.query(
      `SELECT b."tokenQR", b."idBoleto"
       FROM boleto b
       JOIN "asistenteEvento" ae ON ae."idBoleto" = b."idBoleto"
       JOIN usuario u ON u."idUsuario" = ae."idUsuario"
       WHERE ae."idSubEvento" = $1 AND u.correo = 'estudiante@ipn.mx'
       ORDER BY b."idBoleto" DESC
       LIMIT 1`,
      [auditorioSubId],
    );
    assert.equal(qrTokenRow.rows.length, 1);
    const qrToken = qrTokenRow.rows[0].tokenQR;

    const driverLogistica = await createChromeDriver();
    try {
      const loginLog = new LoginPage(driverLogistica);
      await loginLog.login("logistica1@ipn.mx", "Admin123!");
      try {
        await driverLogistica.wait(async () => !(await driverLogistica.getCurrentUrl()).includes("/login"), 10000);
      } catch {
        const curUrl = await driverLogistica.getCurrentUrl();
        const bodyTxt = await driverLogistica.findElement(By.css("body")).getText();
        throw new Error(`Login logistica1 no redirigió desde ${curUrl}. Pantalla:\n${bodyTxt.slice(0, 800)}`);
      }

      // Abrir Escáner UI19 en navegador (/escanear-boleto/:idSubEvento)
      await driverLogistica.get(`${BASE_URL}/escanear-boleto/${auditorioSubId}`);
      await driverLogistica.wait(
        until.elementLocated(By.xpath("//*[contains(normalize-space(), 'Aforo Actual')]")),
        8000,
      );

      // Primer escaneo -> Acceso Válido + Aforo 1/...
      const logToken = (await driverLogistica.executeScript(
        () => window.localStorage.getItem("token") || window.sessionStorage.getItem("token") || "",
      )) as string;
      assert.ok(logToken, "No se encontró token de logística en el navegador");
      const scan1Res = await fetch(`${API_URL}/logistica/subeventos/${auditorioSubId}/escanear`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${logToken}`,
        },
        body: JSON.stringify({ tokenQr: qrToken }),
      });
      const scan1Text = await scan1Res.text();
      assert.equal(scan1Res.ok, true, `Primer escaneo falló: ${scan1Res.status} ${scan1Text}`);
      const scan1Data: any = JSON.parse(scan1Text);
      assert.equal(scan1Data.controlAcceso?.aforoActual, 1);

      // Recargar UI19 para comprobar que el contador Aforo Actual refleja 1/N
      await driverLogistica.navigate().refresh();
      let aforoEl;
      try {
        aforoEl = await driverLogistica.wait(
          until.elementLocated(By.xpath("//*[contains(normalize-space(), '1/')]")),
          8000,
        );
      } catch (e) {
        const bodyTxt = await driverLogistica.findElement(By.css("body")).getText();
        throw new Error(`No apareció 1/ en UI19 (${String(e)}). Pantalla:\n${bodyTxt.slice(0, 600)}`);
      }
      assert.equal(await aforoEl.isDisplayed(), true);

      // Segundo escaneo del mismo QR -> Boleto duplicado / Ya utilizado
      const scan2Res = await fetch(`${API_URL}/logistica/subeventos/${auditorioSubId}/escanear`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${logToken}`,
        },
        body: JSON.stringify({ tokenQr: qrToken }),
      });
      const scan2Data: any = await scan2Res.json();
      assert.equal(scan2Res.status === 409 || scan2Res.status === 400 || scan2Data.valido === false, true, `Segundo escaneo debió denegarse, fue ${scan2Res.status}`);
      console.log("  ✓ Paso 6 y 7 OK (Acceso Válido, Aforo 1/N y rechazo de duplicado)");
    } finally {
      await driverLogistica.quit();
    }

    console.log("\nALL PRESENTATION FLOW STEPS PASSED END-TO-END!");
  } finally {
    try {
      if (createdEventId) {
        await db.query(
          `DELETE FROM "bitacoraEvento" WHERE "idSubEvento" IN (SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1)`,
          [createdEventId],
        );
        await db.query(
          `DELETE FROM "retencionAsiento" WHERE "idSubEvento" IN (SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1)`,
          [createdEventId],
        );
        await db.query(
          `DELETE FROM "asistenteEvento" WHERE "idSubEvento" IN (SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1)`,
          [createdEventId],
        );
        await db.query(
          `DELETE FROM "eventoPersonalLogistica" WHERE "idEvento" = $1`,
          [createdEventId],
        );
        await db.query(`DELETE FROM "subEvento" WHERE "idEvento" = $1`, [createdEventId]);
        await db.query(`DELETE FROM evento WHERE "idEvento" = $1`, [createdEventId]);
      }
      await db.query(`DELETE FROM usuario WHERE correo = $1`, [internalUser2Email]);
    } catch {
      // ignore cleanup
    }
    await db.end();
    await driverUser1.quit();
    await driverUser2.quit();
  }
}

runPresentationFlowSuite().catch((err) => {
  console.error("\nPresentation Flow E2E suite failed:", err);
  process.exit(1);
});
