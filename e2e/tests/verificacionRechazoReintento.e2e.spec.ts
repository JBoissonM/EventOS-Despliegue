import assert from "node:assert/strict";
import path from "node:path";
import { By, WebDriver, until } from "selenium-webdriver";
import { LoginPage } from "../pages/LoginPage";
import {
  API_URL,
  BASE_URL,
  connectTestDb,
  createChromeDriver,
} from "../utils/testEnv";

const SAMPLE_PDF = path.resolve(
  __dirname,
  "../fixtures/comprobante.pdf",
);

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

async function runVerificationRejectionRetrySuite(): Promise<void> {
  const driver: WebDriver = await createChromeDriver();
  const db = await connectTestDb();

  const suffix = Date.now().toString().slice(-6);
  const userEmail = `rej.e2e.${suffix}@alumno.ipn.mx`;
  const rejectionReason =
    "La credencial adjunta está borrosa y no se distingue la boleta.";

  try {
    const passwordHash = await Bun.password.hash("Admin123!", {
      algorithm: "bcrypt",
      cost: 10,
    });
    const insertRes = await db.query(
      `INSERT INTO usuario (
        nombre, "apellidoPa", "apellidoMa", correo, contrasena, estatus,
        "esVerificado", "tipoCuenta", "esJefeAcademia"
      ) VALUES ($1, $2, $3, $4, $5, true, 'No verificado', 'Usuario Interno', false)
      RETURNING "idUsuario"`,
      ["Carlos", "Prueba", "Rechazo", userEmail, passwordHash],
    );
    const idUsuario = Number(insertRes.rows[0].idUsuario);

    // 1. Usuario inicia sesión y envía primera verificación en UI32
    console.log("Paso 1: Usuario envía verificación inicial en /verificacion...");
    const loginPage = new LoginPage(driver);
    await loginPage.login(userEmail, "Admin123!");
    await driver.wait(until.urlContains("/menu-asistente"), 10000);

    await driver.get(`${BASE_URL}/verificacion`);
    const boletaInput = await driver.wait(
      until.elementLocated(By.id("infoAdicional")),
      8000,
    );
    await boletaInput.sendKeys("2020630111");
    await (await driver.findElement(By.css("input[type='file']"))).sendKeys(SAMPLE_PDF);
    const submitBtn = await driver.findElement(By.css("button[type='submit']"));
    await driver.executeScript("arguments[0].click();", submitBtn);
    await driver.wait(until.urlContains("/perfil"), 10000);

    const verifRow1 = await db.query(
      `SELECT "idVerificacion" FROM verificacion WHERE "idUsuario" = $1 ORDER BY "idVerificacion" DESC LIMIT 1`,
      [idUsuario],
    );
    assert.equal(verifRow1.rows.length, 1);
    const idVerif1 = Number(verifRow1.rows[0].idVerificacion);
    console.log(`  ✓ Verificación inicial enviada (id=${idVerif1})`);

    // 2. Subdirección rechaza la verificación con motivo específico
    console.log("Paso 2: Subdirección rechaza la solicitud con motivo...");
    const subToken = await loginApi("subdireccion@ipn.mx", "Admin123!");
    const rejRes = await fetch(
      `${API_URL}/usuarios/verificaciones/${idVerif1}/rechazar`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${subToken}`,
        },
        body: JSON.stringify({ motivoRechazo: rejectionReason }),
      },
    );
    assert.equal(rejRes.ok, true, `Rechazo falló: ${rejRes.status}`);
    console.log("  ✓ Solicitud rechazada");

    // 3. Usuario entra a /perfil y ve estado Rechazada, motivo y botón "Volver a verificar"
    console.log("Paso 3: Usuario revisa /perfil y ve motivo + Volver a verificar...");
    await driver.navigate().refresh();
    await driver.wait(
      until.elementLocated(
        By.xpath("//*[contains(normalize-space(), 'Tu solicitud de verificación anterior fue rechazada')]"),
      ),
      8000,
    );
    await driver.wait(
      until.elementLocated(
        By.xpath(`//*[contains(normalize-space(), ${JSON.stringify(rejectionReason)})]`),
      ),
      5000,
    );
    const perfilReintentarBtn = await driver.wait(
      until.elementLocated(By.xpath("//button[normalize-space()='Volver a verificar']")),
      5000,
    );
    await driver.executeScript("arguments[0].click();", perfilReintentarBtn);
    await driver.wait(until.urlContains("/verificacion"), 8000);
    console.log("  ✓ /perfil mostró rechazo, motivo y navegó a /verificacion");

    // 4. Usuario en /verificacion ve el aviso de rechazo previo, motivo y da clic en "Volver a verificar"
    console.log("Paso 4: Usuario en /verificacion ve motivo, abre formulario y reenvía...");
    await driver.wait(
      until.elementLocated(
        By.xpath("//*[contains(normalize-space(), 'Solicitud de verificación rechazada previamente')]"),
      ),
      8000,
    );
    await driver.wait(
      until.elementLocated(
        By.xpath(`//*[contains(normalize-space(), ${JSON.stringify(rejectionReason)})]`),
      ),
      5000,
    );
    const retryBtn = await driver.findElement(
      By.xpath("//button[normalize-space()='Volver a verificar']"),
    );
    await driver.executeScript("arguments[0].click();", retryBtn);

    const boletaInput2 = await driver.wait(
      until.elementLocated(By.id("infoAdicional")),
      8000,
    );
    await boletaInput2.sendKeys("2020630222");
    await (await driver.findElement(By.css("input[type='file']"))).sendKeys(SAMPLE_PDF);
    const submitBtn2 = await driver.findElement(By.css("button[type='submit']"));
    await driver.executeScript("arguments[0].click();", submitBtn2);
    await driver.wait(until.urlContains("/perfil"), 10000);

    // Verificar en /perfil que volvió a "En revisión" y se limpió motivoRechazoVerificacion
    await driver.wait(
      until.elementLocated(By.xpath("//*[normalize-space()='En revisión']")),
      8000,
    );
    const userAfterRetry = await db.query(
      `SELECT "motivoRechazoVerificacion" FROM usuario WHERE "idUsuario" = $1`,
      [idUsuario],
    );
    assert.equal(userAfterRetry.rows[0].motivoRechazoVerificacion, null);
    console.log("  ✓ Reenvío exitoso: estado En revisión y motivo limpiado");

    // 5. Subdirección aprueba la segunda solicitud -> cuenta Verificada
    console.log("Paso 5: Subdirección aprueba la segunda solicitud...");
    const verifRow2 = await db.query(
      `SELECT "idVerificacion" FROM verificacion WHERE "idUsuario" = $1 ORDER BY "idVerificacion" DESC LIMIT 1`,
      [idUsuario],
    );
    assert.equal(verifRow2.rows.length, 1);
    const idVerif2 = Number(verifRow2.rows[0].idVerificacion);

    const aprRes = await fetch(
      `${API_URL}/usuarios/verificaciones/${idVerif2}/aprobar`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${subToken}` },
      },
    );
    assert.equal(aprRes.ok, true, `Aprobación falló: ${aprRes.status}`);

    await driver.navigate().refresh();
    await driver.wait(
      until.elementLocated(By.xpath("//*[normalize-space()='Verificado']")),
      8000,
    );
    console.log("  ✓ Paso 5 OK (Cuenta Verificada tras reintento)");
    console.log("\nVERIFICATION REJECTION + RETRY SUITE PASSED!");
  } finally {
    try {
      await db.query(`DELETE FROM verificacion WHERE "idUsuario" IN (SELECT "idUsuario" FROM usuario WHERE correo = $1)`, [userEmail]);
      await db.query(`DELETE FROM usuario WHERE correo = $1`, [userEmail]);
    } catch {
      // ignore cleanup
    }
    await db.end();
    await driver.quit();
  }
}

runVerificationRejectionRetrySuite().catch((err) => {
  console.error("\nVerification Rejection Retry E2E suite failed:", err);
  process.exit(1);
});
