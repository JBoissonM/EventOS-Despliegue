import assert from "node:assert/strict";
import path from "node:path";
import { By, WebDriver, until } from "selenium-webdriver";
import { AccountVerificationPage } from "../pages/AccountVerificationPage";
import { LoginPage } from "../pages/LoginPage";
import {
  API_URL,
  BASE_URL,
  connectTestDb,
  createChromeDriver,
} from "../utils/testEnv";

async function clearSession(driver: WebDriver): Promise<void> {
  const url = await driver.getCurrentUrl();
  if (url.startsWith("http")) {
    await driver.executeScript(() => {
      window.localStorage.clear();
      window.sessionStorage.clear();
    });
  }
}

async function createConfirmedUser(
  db: any,
  email: string,
  tipoCuenta: "Usuario Interno" | "Usuario Externo",
  nombre: string,
  apellidoPa: string,
): Promise<void> {
  // Reuse seeded bcrypt hash for Admin123! so we don't hit auth throttle limits
  const hashRes = await db.query(
    `SELECT contrasena FROM usuario WHERE correo = 'estudiante@ipn.mx' LIMIT 1`,
  );
  const passwordHash = hashRes.rows[0].contrasena;
  await db.query(
    `INSERT INTO usuario (nombre, "apellidoPa", "apellidoMa", correo, contrasena, estatus, "esVerificado", "tipoCuenta", "esJefeAcademia")
     VALUES ($1, $2, 'PerfilTest', $3, $4, true, 'No verificado', $5, false)`,
    [nombre, apellidoPa, email, passwordHash, tipoCuenta],
  );
}

async function runVerificationProfilesSuite(): Promise<void> {
  const driver: WebDriver = await createChromeDriver();
  const loginPage = new LoginPage(driver);
  const verifPage = new AccountVerificationPage(driver);
  const db = await connectTestDb();

  const suffix = Date.now().toString().slice(-6);
  const letterSuffix = suffix
    .split("")
    .map((d) => String.fromCharCode(65 + Number(d)))
    .join("");
  const password = "Admin123!";
  const pdfPath = path.resolve(__dirname, "../fixtures/comprobante.pdf");

  const users = {
    estudiante: `est.${suffix}@alumno.ipn.mx`,
    profesor: `prof.${suffix}@ipn.mx`,
    empresa: `emp.${suffix}@gmail.com`,
    externo: `ext.${suffix}@gmail.com`,
  };

  try {
    await createConfirmedUser(db, users.estudiante, "Usuario Interno", "Ana", `Est${letterSuffix}`);
    await createConfirmedUser(db, users.profesor, "Usuario Interno", "Carlos", `Prof${letterSuffix}`);
    await createConfirmedUser(db, users.empresa, "Usuario Externo", "Laura", `Emp${letterSuffix}`);
    await createConfirmedUser(db, users.externo, "Usuario Externo", "Mario", `Ext${letterSuffix}`);

    // 1. ESTUDIANTE
    console.log("Running TC-PROF-01: Verificación de perfil Estudiante...");
    await clearSession(driver);
    await loginPage.login(users.estudiante, password);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);
    await verifPage.openVerificationForm();
    await verifPage.selectProfileType("Estudiante");
    await verifPage.fillAdditionalInfo("2022630999");
    await verifPage.attachPdf(pdfPath);
    await verifPage.submitVerificationRequest();
    await driver.wait(until.urlContains("/perfil"), 10000);
    assert.equal(await verifPage.isBadgeVisible("En revisión"), true);
    console.log("  ✓ TC-PROF-01 passed (Estudiante)");

    // 2. PROFESOR
    console.log("Running TC-PROF-02: Verificación de perfil Profesor...");
    await clearSession(driver);
    await loginPage.login(users.profesor, password);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);
    await verifPage.openVerificationForm();
    await verifPage.selectProfileType("Profesor");
    await verifPage.fillAdditionalInfo("123456");
    await verifPage.attachPdf(pdfPath);
    await verifPage.submitVerificationRequest();
    await driver.wait(until.urlContains("/perfil"), 10000);
    assert.equal(await verifPage.isBadgeVisible("En revisión"), true);
    console.log("  ✓ TC-PROF-02 passed (Profesor)");

    // 3. EMPRESA
    console.log("Running TC-PROF-03: Verificación de perfil Empresa...");
    await clearSession(driver);
    await loginPage.login(users.empresa, password);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);
    await verifPage.openVerificationForm();
    await verifPage.selectProfileType("Empresa");
    await verifPage.fillAdditionalInfo("Tecnologías ESCOM S.A.");
    await verifPage.attachPdf(pdfPath);
    await verifPage.submitVerificationRequest();
    await driver.wait(until.urlContains("/perfil"), 10000);
    assert.equal(await verifPage.isBadgeVisible("En revisión"), true);
    console.log("  ✓ TC-PROF-03 passed (Empresa)");

    // 4. EXTERNO
    console.log("Running TC-PROF-04: Verificación de perfil Externo...");
    await clearSession(driver);
    await loginPage.login(users.externo, password);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);
    await verifPage.openVerificationForm();
    await verifPage.selectProfileType("Externo");
    await verifPage.attachPdf(pdfPath);
    await verifPage.submitVerificationRequest();
    await driver.wait(until.urlContains("/perfil"), 10000);
    assert.equal(await verifPage.isBadgeVisible("En revisión"), true);
    console.log("  ✓ TC-PROF-04 passed (Externo)");

    // 5. SUBDIRECCIÓN VE LOS 4 PERFILES EN UI
    console.log("Running TC-PROF-05: Subdirección visualiza los 4 perfiles en /subdireccion/verificaciones...");
    await clearSession(driver);
    await loginPage.login("subdireccion@ipn.mx", "Admin123!");
    await driver.wait(until.urlContains("/subdireccion/menu-principal"), 10000);
    await verifPage.openSubdireccionVerificationsList();

    for (const [perfil, lastNamePrefix] of [
      ["Estudiante", `Est${letterSuffix}`],
      ["Profesor", `Prof${letterSuffix}`],
      ["Empresa", `Emp${letterSuffix}`],
      ["Externo", `Ext${letterSuffix}`],
    ]) {
      await verifPage.searchInVerificationsList(lastNamePrefix);
      const rowVisible = await verifPage.isTextVisible(perfil, 5000);
      assert.equal(
        rowVisible,
        true,
        `Subdirección debe ver el perfil ${perfil} en la tabla`,
      );
    }
    console.log("  ✓ TC-PROF-05 passed");
    console.log("\nAll 5 Verification Profiles E2E tests passed successfully!");
  } finally {
    try {
      const emails = Object.values(users);
      await db.query(
        `DELETE FROM verificacion WHERE "idUsuario" IN (SELECT "idUsuario" FROM usuario WHERE correo = ANY($1))`,
        [emails],
      );
      await db.query(`DELETE FROM usuario WHERE correo = ANY($1)`, [emails]);
    } catch {
      // ignore cleanup error
    }
    await db.end();
    await driver.quit();
  }
}

runVerificationProfilesSuite().catch((err) => {
  console.error("\nVerification Profiles E2E test suite failed:", err);
  process.exit(1);
});
