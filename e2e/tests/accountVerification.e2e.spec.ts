import assert from "node:assert/strict";
import path from "node:path";
import { By, WebDriver, until } from "selenium-webdriver";
import { AccountVerificationPage } from "../pages/AccountVerificationPage";
import { LoginPage } from "../pages/LoginPage";
import { RegisterPage } from "../pages/RegisterPage";
import {
  API_URL,
  BASE_URL,
  connectTestDb,
  createChromeDriver,
} from "../utils/testEnv";

async function clearBrowserSession(driver: WebDriver): Promise<void> {
  await driver.executeScript(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
  });
}

async function runAccountVerificationSuite(): Promise<void> {
  const driver: WebDriver = await createChromeDriver();
  const registerPage = new RegisterPage(driver);
  const loginPage = new LoginPage(driver);
  const verifPage = new AccountVerificationPage(driver);
  const db = await connectTestDb();

  const uniqueSuffix = Date.now().toString().slice(-7);
  const letterSuffix = uniqueSuffix
    .split("")
    .map((d) => String.fromCharCode(65 + Number(d)))
    .join("");
  const firstName = "Valeria";
  const lastNamePa = `Verif${letterSuffix}`;
  const lastNameMa = "Prueba";
  const fullName = `${firstName} ${lastNamePa} ${lastNameMa}`;
  const testEmail = `verif.e2e.${uniqueSuffix}@alumno.ipn.mx`;
  const testPassword = "Password123!";
  const validBoleta = "2022630456";
  const pdfFixturePath = path.resolve(__dirname, "../fixtures/comprobante.pdf");

  try {
    // =========================================================================
    // TC-VER-01: Registro en UI, bloqueo antes de confirmar correo, confirmación
    //            por enlace en /confirmar-registro y login exitoso
    // =========================================================================
    console.log(
      "Running TC-VER-01: UI registration -> login blocked before confirmation -> /confirmar-registro -> login...",
    );
    await registerPage.open();
    await registerPage.fillForm({
      correo: testEmail,
      nombre: firstName,
      apellidoPa: lastNamePa,
      apellidoMaterno: lastNameMa,
      contrasena: testPassword,
      confirmarContrasena: testPassword,
    });
    await registerPage.submit();

    const successModalVisible = await registerPage.waitForSuccessModal(10000);
    assert.equal(
      successModalVisible,
      true,
      "Expected registration success modal after submitting /registro",
    );

    const registrationToken = await driver.executeScript<string | null>(() => {
      return (window as any).__lastRegistrationToken || null;
    });
    assert.equal(
      Boolean(registrationToken),
      true,
      "Expected __lastRegistrationToken exposed in dev/test mode",
    );

    await registerPage.acceptSuccessModal();

    // Try logging in BEFORE confirming email -> must be blocked
    await loginPage.login(testEmail, testPassword);
    await driver.sleep(1000);
    const currentUrlBeforeConfirm = await driver.getCurrentUrl();
    assert.equal(
      currentUrlBeforeConfirm.includes("/menu-asistente"),
      false,
      "Unconfirmed account must NOT reach /menu-asistente before email confirmation",
    );

    // Confirm email via UI route /confirmar-registro?token=...
    await driver.get(
      `${BASE_URL}/confirmar-registro?token=${encodeURIComponent(registrationToken!)}`,
    );
    const emailConfirmedVisible = await verifPage.isTextVisible(
      "¡Correo verificado con éxito!",
      10000,
    );
    assert.equal(
      emailConfirmedVisible,
      true,
      "Expected '¡Correo verificado con éxito!' on /confirmar-registro",
    );

    // Log in now that email is confirmed
    await loginPage.login(testEmail, testPassword);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);
    console.log("  ✓ TC-VER-01 passed");

    // =========================================================================
    // TC-VER-02: Usuario sin verificar en /perfil -> navega a /verificacion ->
    //            validación de archivo PDF obligatorio
    // =========================================================================
    console.log(
      "Running TC-VER-02: Unverified user on /perfil -> /verificacion -> missing PDF validation...",
    );
    await verifPage.openProfile();
    assert.equal(
      await verifPage.isBadgeVisible("Sin verificar"),
      true,
      "Expected 'Sin verificar' badge on /perfil",
    );
    await verifPage.clickVerifyAccountFromProfile();

    await verifPage.submitVerificationRequest();
    assert.equal(
      await verifPage.isTextVisible(
        "Por favor adjunta el archivo PDF correspondiente.",
      ),
      true,
      "Expected missing PDF client-side error",
    );
    console.log("  ✓ TC-VER-02 passed");

    // =========================================================================
    // TC-VER-03: Campos dinámicos según Tipo de perfil (Estudiante, Profesor, Empresa, Externo)
    // =========================================================================
    console.log(
      "Running TC-VER-03: Dynamic fields per Tipo de perfil...",
    );
    assert.equal(
      await verifPage.isTextVisible("Número de boleta"),
      true,
      "Expected 'Número de boleta' for Estudiante",
    );

    await verifPage.selectProfileType("Profesor");
    assert.equal(
      await verifPage.isTextVisible("Número de empleado"),
      true,
      "Expected 'Número de empleado' for Profesor",
    );

    await verifPage.selectProfileType("Empresa");
    assert.equal(
      await verifPage.isTextVisible("Nombre de empresa o dependencia"),
      true,
      "Expected 'Nombre de empresa o dependencia' for Empresa",
    );

    await verifPage.selectProfileType("Externo");
    const infoInputs = await driver.findElements(By.id("infoAdicional"));
    assert.equal(
      infoInputs.length,
      0,
      "Externo profile should hide #infoAdicional input",
    );

    await verifPage.selectProfileType("Estudiante");
    await driver.wait(until.elementLocated(By.id("infoAdicional")), 5000);
    console.log("  ✓ TC-VER-03 passed");

    // =========================================================================
    // TC-VER-04: Validación de formato inválido de boleta en backend
    // =========================================================================
    console.log(
      "Running TC-VER-04: Invalid boleta format rejected by backend...",
    );
    await verifPage.fillAdditionalInfo("ABC-INVALID");
    await verifPage.attachPdf(pdfFixturePath);
    await verifPage.submitVerificationRequest();

    assert.equal(
      await verifPage.isTextVisible("dígitos válidos", 8000),
      true,
      "Expected backend validation error for invalid boleta format",
    );
    console.log("  ✓ TC-VER-04 passed");

    // =========================================================================
    // TC-VER-05: Envío válido -> redirección a /perfil -> badge 'En revisión' y estado Pendiente en BD
    // =========================================================================
    console.log(
      "Running TC-VER-05: Valid verification submission -> 'En revisión' on /perfil & Pendiente in DB...",
    );
    await verifPage.fillAdditionalInfo(validBoleta);
    await verifPage.submitVerificationRequest();
    await driver.wait(until.urlContains("/perfil"), 10000);

    assert.equal(
      await verifPage.isBadgeVisible("En revisión"),
      true,
      "Expected 'En revisión' badge after submitting verification",
    );
    assert.equal(
      await verifPage.isTextVisible(
        "Tu solicitud de verificación se encuentra en revisión por parte de Subdirección",
      ),
      true,
      "Expected pending review banner on /perfil",
    );

    const dbPendingCheck = await db.query(
      `SELECT v."idVerificacion", u."esVerificado"
       FROM verificacion v
       JOIN usuario u ON u."idUsuario" = v."idUsuario"
       WHERE u.correo = $1
       ORDER BY v."idVerificacion" DESC
       LIMIT 1`,
      [testEmail],
    );
    assert.equal(dbPendingCheck.rows.length, 1);
    assert.equal(dbPendingCheck.rows[0].esVerificado, "No verificado");
    const firstVerificationId = dbPendingCheck.rows[0].idVerificacion;
    console.log("  ✓ TC-VER-05 passed");

    // =========================================================================
    // TC-VER-06: Seguridad RBAC: Asistente normal no puede listar ni aprobar verificaciones
    // =========================================================================
    console.log(
      "Running TC-VER-06: RBAC security check -> Asistente gets 403 on Subdirección verification endpoints...",
    );
    const assistantToken = await driver.executeScript<string | null>(() => {
      return window.localStorage.getItem("token");
    });
    assert.equal(Boolean(assistantToken), true);

    const listForbiddenRes = await fetch(
      `${API_URL}/usuarios/verificaciones/pendientes`,
      { headers: { Authorization: `Bearer ${assistantToken}` } },
    );
    assert.equal(
      listForbiddenRes.status,
      403,
      `Expected 403 for Asistente listing verifications, got ${listForbiddenRes.status}`,
    );

    const approveForbiddenRes = await fetch(
      `${API_URL}/usuarios/verificaciones/${firstVerificationId}/aprobar`,
      {
        method: "PATCH",
        headers: { Authorization: `Bearer ${assistantToken}` },
      },
    );
    assert.equal(
      approveForbiddenRes.status,
      403,
      `Expected 403 for Asistente approving verification, got ${approveForbiddenRes.status}`,
    );
    console.log("  ✓ TC-VER-06 passed");

    // =========================================================================
    // TC-VER-07: Subdirección revisa en UI (/subdireccion/verificaciones),
    //            valida modal de rechazo y RECHAZA la solicitud
    // =========================================================================
    console.log(
      "Running TC-VER-07: Subdirección UI review -> reject modal validations -> REJECT request...",
    );
    await clearBrowserSession(driver);
    await loginPage.login("subdireccion@ipn.mx", "Admin123!");
    await driver.wait(until.urlContains("/subdireccion/menu-principal"), 10000);

    await verifPage.openSubdireccionVerificationsList();
    await verifPage.searchInVerificationsList(lastNamePa);
    await verifPage.clickVerSolicitudFor(lastNamePa);

    // Check detail data rendered properly
    assert.equal(await verifPage.isTextVisible(testEmail), true);
    assert.equal(await verifPage.isTextVisible(validBoleta), true);
    assert.equal(await verifPage.isTextVisible("Pendiente"), true);

    // Reject modal validation 1: submit without selecting reason
    await verifPage.openRejectModal();
    await verifPage.submitRejectModal();
    assert.equal(
      await verifPage.isTextVisible("Por favor selecciona un motivo de rechazo."),
      true,
      "Expected error when submitting rejection without reason",
    );

    // Reject modal validation 2: select 'Otro motivo' with empty details
    await verifPage.selectRejectionReason("Otro motivo");
    await verifPage.submitRejectModal();
    assert.equal(
      await verifPage.isTextVisible(
        "Debes escribir el detalle u observaciones adicionales cuando seleccionas Otro motivo.",
      ),
      true,
      "Expected error when 'Otro motivo' has empty details",
    );

    // Perform actual rejection
    await verifPage.selectRejectionReason(
      "Documento probatorio ilegible o incompleto",
    );
    await verifPage.submitRejectModal();

    assert.equal(
      await verifPage.isTextVisible(
        "Solicitud de verificación rechazada correctamente.",
        8000,
      ),
      true,
      "Expected rejection success banner",
    );
    await driver.wait(until.urlContains("/subdireccion/verificaciones"), 8000);
    await driver.wait(
      async () =>
        !(await driver.getCurrentUrl()).match(/\/subdireccion\/verificaciones\/\d+/),
      8000,
    );

    // Confirm DB state after rejection
    const dbRejectedCheck = await db.query(
      `SELECT u."esVerificado",
              (SELECT COUNT(*)::int FROM verificacion v WHERE v."idVerificacion" = $1) AS remaining
       FROM usuario u
       WHERE u.correo = $2`,
      [firstVerificationId, testEmail],
    );
    assert.equal(dbRejectedCheck.rows[0].esVerificado, "No verificado");
    assert.equal(dbRejectedCheck.rows[0].remaining, 0);
    console.log("  ✓ TC-VER-07 passed");

    // =========================================================================
    // TC-VER-08: Usuario rechazado vuelve a /perfil (estado 'Sin verificar') y
    //            reenvía nueva solicitud desde /verificacion
    // =========================================================================
    console.log(
      "Running TC-VER-08: Rejected user returns to 'Sin verificar' and re-submits verification...",
    );
    await clearBrowserSession(driver);
    await loginPage.login(testEmail, testPassword);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);

    await verifPage.openProfile();
    assert.equal(
      await verifPage.isBadgeVisible("Sin verificar"),
      true,
      "Rejected user should see 'Sin verificar' again on /perfil",
    );

    await verifPage.clickVerifyAccountFromProfile();
    await verifPage.fillAdditionalInfo(validBoleta);
    await verifPage.attachPdf(pdfFixturePath);
    await verifPage.submitVerificationRequest();
    await driver.wait(until.urlContains("/perfil"), 10000);

    assert.equal(
      await verifPage.isBadgeVisible("En revisión"),
      true,
      "Re-submitted user should return to 'En revisión'",
    );
    console.log("  ✓ TC-VER-08 passed");

    // =========================================================================
    // TC-VER-09: Subdirección busca la nueva solicitud en UI y la APRUEBA
    // =========================================================================
    console.log(
      "Running TC-VER-09: Subdirección locates re-submitted request in UI and APPROVES it...",
    );
    await clearBrowserSession(driver);
    await loginPage.login("subdireccion@ipn.mx", "Admin123!");
    await driver.wait(until.urlContains("/subdireccion/menu-principal"), 10000);

    await verifPage.openSubdireccionVerificationsList();
    await verifPage.searchInVerificationsList(lastNamePa);
    await verifPage.clickVerSolicitudFor(lastNamePa);

    await verifPage.approveFromDetail();
    assert.equal(
      await verifPage.isTextVisible("¡Usuario verificado con éxito!", 8000),
      true,
      "Expected approval success banner",
    );

    // Wait for redirect back to /subdireccion/verificaciones
    await driver.wait(
      async () =>
        !(await driver.getCurrentUrl()).match(/\/subdireccion\/verificaciones\/\d+/),
      8000,
    );

    // Verify approved user no longer appears in pending list
    await verifPage.searchInVerificationsList(lastNamePa);
    assert.equal(
      await verifPage.isTextVisible(
        "No se encontraron solicitudes que coincidan con la búsqueda.",
        6000,
      ),
      true,
      "Approved request should be removed from pending list",
    );
    console.log("  ✓ TC-VER-09 passed");

    // =========================================================================
    // TC-VER-10: Usuario aprobado inicia sesión y /perfil muestra 'Verificado'
    //            + validación en PostgreSQL
    // =========================================================================
    console.log(
      "Running TC-VER-10: Approved user sees 'Verificado' on /perfil and esVerificado=true in DB...",
    );
    await clearBrowserSession(driver);
    await loginPage.login(testEmail, testPassword);
    await driver.wait(until.urlContains("/menu-asistente"), 10000);

    await verifPage.openProfile();
    assert.equal(
      await verifPage.isBadgeVisible("Verificado"),
      true,
      "Expected 'Verificado' badge on /perfil after approval",
    );

    const warningBanners = await driver.findElements(
      By.xpath(
        "//*[contains(normalize-space(),'Verifica tu cuenta para realizar una solicitud')]",
      ),
    );
    assert.equal(
      warningBanners.length,
      0,
      "Verification banner must disappear once verified",
    );

    const dbApprovedCheck = await db.query(
      `SELECT "esVerificado" FROM usuario WHERE correo = $1`,
      [testEmail],
    );
    assert.equal(dbApprovedCheck.rows[0].esVerificado, "Verificado");
    console.log("  ✓ TC-VER-10 passed");

    // =========================================================================
    // TC-VER-11: Sesión única (intento de múltiples sesiones simultáneas para
    //            el mismo usuario institucional)
    // =========================================================================
    console.log(
      "Running TC-VER-11: Single-session enforcement check (Session 1 vs Session 2)...",
    );
    const session1LoginRes = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        correo: testEmail,
        contrasena: testPassword,
        captchaToken: "e2e-bypass",
      }),
    });
    assert.equal(session1LoginRes.ok, true, "Session 1 login failed");
    const session1Data: any = await session1LoginRes.json();
    const token1: string = session1Data.access_token;

    const session1CheckBefore = await fetch(`${API_URL}/usuarios/perfil`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    assert.equal(
      session1CheckBefore.status,
      200,
      "Session 1 token should be valid before Session 2 logs in",
    );

    // Session 2 logs in with the same institutional user
    const session2LoginRes = await fetch(`${API_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        correo: testEmail,
        contrasena: testPassword,
        captchaToken: "e2e-bypass",
      }),
    });
    assert.equal(session2LoginRes.ok, true, "Session 2 login failed");
    const session2Data: any = await session2LoginRes.json();
    const token2: string = session2Data.access_token;

    const session2Check = await fetch(`${API_URL}/usuarios/perfil`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    assert.equal(session2Check.status, 200, "Session 2 token should be active");

    // Session 1 must now be invalidated (401 or 403) by registrarSesionUnica
    const session1CheckAfter = await fetch(`${API_URL}/usuarios/perfil`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    assert.equal(
      session1CheckAfter.status === 401 || session1CheckAfter.status === 403,
      true,
      `Expected Session 1 token to be revoked (401/403) after Session 2 login, got ${session1CheckAfter.status}`,
    );
    console.log(
      `  ✓ TC-VER-11 passed (Session 1 revoked with HTTP ${session1CheckAfter.status} -> single session enforced)`,
    );

    console.log(
      "\nAll 11 Account Verification E2E tests (UI Registration -> Email Confirm -> Rejection -> Re-submission -> Approval -> RBAC -> Single Session) passed successfully!",
    );
  } finally {
    try {
      await db.query(
        `DELETE FROM verificacion WHERE "idUsuario" IN (SELECT "idUsuario" FROM usuario WHERE correo = $1)`,
        [testEmail],
      );
      await db.query(`DELETE FROM usuario WHERE correo = $1`, [testEmail]);
    } catch {
      // Ignore cleanup errors
    }
    await db.end();
    await driver.quit();
  }
}

runAccountVerificationSuite().catch((err) => {
  console.error("\nAccount Verification E2E test suite failed:", err);
  process.exit(1);
});
