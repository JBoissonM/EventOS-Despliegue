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

const POSTERS_DIR = "/home/efrainb/EventOS-Limpio/posters";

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

async function runBenitezFlowSuite(): Promise<void> {
  const driverAdmin: WebDriver = await createChromeDriver();
  const driverBenitez: WebDriver = await createChromeDriver();
  const db = await connectTestDb();

  const suffix = Date.now().toString().slice(-6);
  const benitezEmail = `benitez.e2e.${suffix}@ipn.mx`;
  const createdEventIds: number[] = [];

  try {
    // Crear usuario interno verificado para Benitez (no Jefe aún)
    const passwordHash = await Bun.password.hash("Admin123!", {
      algorithm: "bcrypt",
      cost: 10,
    });
    await db.query(
      `INSERT INTO usuario (
        nombre, "apellidoPa", "apellidoMa", correo, contrasena, estatus,
        "esVerificado", "tipoCuenta", "esJefeAcademia"
      ) VALUES ($1, $2, $3, $4, $5, true, 'Verificado', 'Usuario Interno', false)`,
      ["Efrain", "Benitez", "Alvarez", benitezEmail, passwordHash],
    );

    // =========================================================================
    // PASO 1: Admin promueve a Benitez a Jefe de Academia en UI34 (/admin/jefe-departamento)
    // =========================================================================
    console.log("Paso 1: Admin promueve cuenta en UI34 (/admin/jefe-departamento)...");
    const loginAdmin = new LoginPage(driverAdmin);
    await loginAdmin.login("admin@ipn.mx", "Admin123!");
    await driverAdmin.wait(until.urlContains("/menu-admin"), 10000);

    await driverAdmin.get(`${BASE_URL}/admin/jefe-departamento`);
    const searchInput = await driverAdmin.wait(
      until.elementLocated(By.css("input[type='search'], input[placeholder*='Buscar'], input[type='text']")),
      8000,
    );
    await searchInput.clear();
    await searchInput.sendKeys(benitezEmail);

    const assignBtn = await driverAdmin.wait(
      until.elementLocated(
        By.xpath(`//tr[contains(., ${JSON.stringify(benitezEmail)})]//button[normalize-space()='Asignar Jefe']`),
      ),
      8000,
    );
    await driverAdmin.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", assignBtn);

    // Confirmar modal de asignación
    const confirmAssignBtn = await driverAdmin.wait(
      until.elementLocated(By.xpath("//div[contains(@class, 'fixed')]//button[normalize-space()='Asignar']")),
      8000,
    );
    await driverAdmin.executeScript("arguments[0].click();", confirmAssignBtn);

    await driverAdmin.wait(
      until.elementLocated(By.xpath("//span[normalize-space()='✓']")),
      8000,
    );
    const jefeCheck = await db.query(`SELECT "esJefeAcademia" FROM usuario WHERE correo = $1`, [benitezEmail]);
    assert.equal(jefeCheck.rows[0]?.esJefeAcademia, true, "Usuario no quedó con esJefeAcademia = true en BD");
    console.log("  ✓ Paso 1 OK (esJefeAcademia = true vía UI34)");

    // =========================================================================
    // PASO 2: Benitez inicia sesión en viewport móvil (430x932) y valida UI07
    // =========================================================================
    console.log("Paso 2: Benitez en móvil (430x932) abre UI07 y prueba EV18 (< 7 días)...");
    await driverBenitez.manage().window().setRect({ width: 430, height: 932 });
    const loginBenitez = new LoginPage(driverBenitez);
    await loginBenitez.login(benitezEmail, "Admin123!");
    await driverBenitez.wait(until.urlContains("/menu-asistente"), 10000);

    // Limpiar restos de corridas previas de EV18
    await db.query(
      `DELETE FROM "bitacoraEvento" WHERE "idSubEvento" IN (SELECT se."idSubEvento" FROM "subEvento" se JOIN evento e ON e."idEvento" = se."idEvento" WHERE e.nombre LIKE 'Expo Tecnologia y Telecomunicaciones ESCOM %')`,
    );
    await db.query(
      `DELETE FROM "subEvento" WHERE "idEvento" IN (SELECT "idEvento" FROM evento WHERE nombre LIKE 'Expo Tecnologia y Telecomunicaciones ESCOM %')`,
    );
    await db.query(
      `DELETE FROM evento WHERE nombre LIKE 'Expo Tecnologia y Telecomunicaciones ESCOM %'`,
    );

    await driverBenitez.get(`${BASE_URL}/solicitud-evento`);
    try {
      await driverBenitez.wait(until.elementLocated(By.id("campoNombreEvento")), 8000);
    } catch {
      const curUrl = await driverBenitez.getCurrentUrl();
      const bodyTxt = await driverBenitez.findElement(By.css("body")).getText();
      throw new Error(`UI07 no cargó en ${curUrl}. Pantalla:\n${bodyTxt.slice(0, 800)}`);
    }

    // Verificar primero EV16 (2026-11-26) y EV17 (2026-12-01 10:00) vía API para documentar rechazo de fecha pasada
    const benitezToken = (await driverBenitez.executeScript(
      () => window.localStorage.getItem("token") || window.sessionStorage.getItem("token") || "",
    )) as string;
    assert.ok(benitezToken);

    const recintosRes = await db.query(`SELECT "idRecinto", nombre FROM recinto`);
    const findRecinto = (needle: string) => {
      const r = recintosRes.rows.find((row: any) => String(row.nombre).toLowerCase().includes(needle.toLowerCase()));
      assert.ok(r, `No se encontró recinto '${needle}'`);
      return Number(r.idRecinto);
    };
    const idAuditorio = findRecinto("auditorio");
    const idSala14 = findRecinto("sala 14");
    const idLab2105 = findRecinto("2105");

    // Prueba EV16 (fecha pasada 2026-11-26)
    const ev16Poster = await Bun.file(path.join(POSTERS_DIR, "EV16_calidad_pruebas_software.jpg")).arrayBuffer();
    const formEv16 = new FormData();
    formEv16.append("nombre", `EV16 Calidad ${suffix}`);
    formEv16.append("descripcion", "Programa academico sobre diseno de casos de prueba.");
    formEv16.append("justificacion", "Consolida los estandares de aseguramiento de calidad.");
    formEv16.append("idAlcance", "1");
    formEv16.append("poster", new Blob([ev16Poster], { type: "image/jpeg" }), "EV16_calidad_pruebas_software.jpg");
    formEv16.append(
      "subeventos",
      JSON.stringify([
        {
          nombre: "Estrategias de Evaluacion Funcional y Usabilidad",
          descripcion: "Revision de guiones de prueba por casos de uso.",
          idRecinto: idAuditorio,
          fecha: "2026-11-26",
          horaInicio: "16:00",
          horaFin: "18:00",
          idModalidadAcceso: 4,
        },
      ]),
    );
    const resEv16 = await fetch(`${API_URL}/solicitudes`, {
      method: "POST",
      headers: { Authorization: `Bearer ${benitezToken}` },
      body: formEv16,
    });
    console.log(`  EV16 (2026-11-26) status: ${resEv16.status} ${await resEv16.text()}`);

    // Crear EV18 (2026-12-07, multi-actividad, < 7 días) vía UI07 en móvil
    const nombreEv18 = `Expo Tecnologia y Telecomunicaciones ESCOM ${suffix}`;
    await (await driverBenitez.findElement(By.id("campoNombreEvento"))).sendKeys(nombreEv18);

    const alcanceSelect = await driverBenitez.findElement(By.id("selectCategoria"));
    await driverBenitez.executeScript(
      "arguments[0].value='1'; arguments[0].dispatchEvent(new Event('change', { bubbles: true }));",
      alcanceSelect,
    );

    await (await driverBenitez.findElement(By.id("campoDescripcion"))).sendKeys(
      "Evento institucional compuesto por conferencia magistral de redes modernas y practica guiada.",
    );
    await (await driverBenitez.findElement(By.id("campoJustificacion"))).sendKeys(
      "Integra teoria y practica en infraestructura de redes y telecomunicaciones.",
    );

    // Subir poster EV18 (2048x1152)
    await (await driverBenitez.findElement(By.id("campoPoster"))).sendKeys(
      path.join(POSTERS_DIR, "EV18_expo_tecnologia_telecom.jpg"),
    );
    await driverBenitez.sleep(600);

    // Agregar segundo bloque (para EV18 multi-actividad)
    const addActBtn = await driverBenitez.findElement(By.id("botonAgregarFecha"));
    await driverBenitez.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", addActBtn);
    await driverBenitez.wait(until.elementLocated(By.id("selectFecha-1")), 5000);

    // Llenar Actividad 1 (Auditorio Principal, 2026-12-07, 10:00 a 12:00, QR con mapa de asientos = 4)
    const setSelect = async (id: string, val: string) => {
      const el = await driverBenitez.findElement(By.id(id));
      await driverBenitez.executeScript(
        "arguments[0].value=arguments[1]; arguments[0].dispatchEvent(new Event('change', { bubbles: true }));",
        el,
        val,
      );
    };
    const setDate = async (id: string, val: string) => {
      const el = await driverBenitez.findElement(By.id(id));
      await driverBenitez.executeScript(
        `const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
         nativeInputValueSetter.call(arguments[0], arguments[1]);
         arguments[0].dispatchEvent(new Event('input', { bubbles: true }));
         arguments[0].dispatchEvent(new Event('change', { bubbles: true }));`,
        el,
        val,
      );
    };

    await setDate("selectFecha-0", "2026-12-07");
    await setSelect("selectRecinto-0", String(idAuditorio));
    await driverBenitez.sleep(400);
    await setSelect("selectHoraInicio-0", "10:00");
    await driverBenitez.sleep(200);
    await setSelect("selectHoraFinal-0", "12:00");
    await setSelect("selectBoleto-0", "4");

    await setDate("selectFecha-1", "2026-12-07");
    await setSelect("selectRecinto-1", String(idLab2105));
    await driverBenitez.sleep(400);
    await setSelect("selectHoraInicio-1", "12:30");
    await driverBenitez.sleep(200);
    await setSelect("selectHoraFinal-1", "14:30");

    // Nombres y descripciones de las 2 actividades (multi-actividad) vía ModalSubevento
    const subInfoBtns = await driverBenitez.findElements(
      By.css("button[id^='botonVerInformacion-']"),
    );
    assert.equal(subInfoBtns.length, 2, `Se esperaban 2 botones de info de subevento, hubo ${subInfoBtns.length}`);

    const actDetails = [
      {
        nombre: "Conferencia Redes 5G y Enrutamiento Moderno",
        desc: "Exposicion sobre arquitecturas convergentes de red, latencia y alta disponibilidad.",
      },
      {
        nombre: "Practica Guiada de Infraestructura IP",
        desc: "Configuracion de protocolos de enrutamiento y verificacion de convergencia en topologia.",
      },
    ];

    for (let i = 0; i < 2; i++) {
      await driverBenitez.executeScript(
        "arguments[0].scrollIntoView({block:'center'}); arguments[0].click();",
        subInfoBtns[i],
      );
      const modalNombre = await driverBenitez.wait(
        until.elementLocated(By.xpath("//dialog[@open]//input | //div[contains(@class,'fixed')]//input[@type='text']")),
        5000,
      );
      await modalNombre.clear();
      await modalNombre.sendKeys(actDetails[i].nombre);
      const modalDesc = await driverBenitez.findElement(
        By.xpath("//dialog[@open]//textarea | //div[contains(@class,'fixed')]//textarea"),
      );
      await modalDesc.clear();
      await modalDesc.sendKeys(actDetails[i].desc);
      const saveModalBtn = await driverBenitez.findElement(
        By.xpath("//dialog[@open]//button[normalize-space()='Guardar' or normalize-space()='Aceptar' or normalize-space()='Listo'] | //div[contains(@class,'fixed')]//button[normalize-space()='Guardar' or normalize-space()='Aceptar' or normalize-space()='Listo']"),
      );
      await driverBenitez.executeScript("arguments[0].click();", saveModalBtn);
      await driverBenitez.sleep(200);
    }

    const submitBtn = await driverBenitez.findElement(By.css("button[type='submit']"));
    await driverBenitez.executeScript("arguments[0].scrollIntoView({block:'center'}); arguments[0].click();", submitBtn);

    // Debe abrir directo el modal de confirmación (SIN modal urgente porque es Jefe de Academia)
    await driverBenitez.wait(
      until.elementLocated(By.xpath("//*[contains(normalize-space(), 'Confirmar solicitud')]")),
      8000,
    );
    const confirmSolicBtn = await driverBenitez.findElement(
      By.xpath("//dialog[@open]//button[normalize-space()='Aceptar'] | //div[contains(@class,'fixed')]//button[normalize-space()='Aceptar']"),
    );
    await driverBenitez.executeScript("arguments[0].click();", confirmSolicBtn);

    try {
      await driverBenitez.wait(
        until.elementLocated(By.xpath("//*[contains(normalize-space(), 'Operación exitosa')]")),
        10000,
      );
    } catch {
      const bodyTxt = await driverBenitez.findElement(By.css("body")).getText();
      throw new Error(`EV18 no mostró Operación exitosa. Pantalla:\n${bodyTxt.slice(-900)}`);
    }
    const acceptSuccessBtn = await driverBenitez.findElement(
      By.xpath("//button[normalize-space()='Aceptar']"),
    );
    await driverBenitez.executeScript("arguments[0].click();", acceptSuccessBtn);

    // Verificar en BD que EV18 quedó APROBADO automáticamente (idEstadoEvento = 2)
    const ev18Row = await db.query(
      `SELECT "idEvento", "idEstadoEvento", poster FROM evento WHERE nombre = $1`,
      [nombreEv18],
    );
    assert.equal(ev18Row.rows.length, 1, "EV18 no se guardó en BD");
    const ev18Id = Number(ev18Row.rows[0].idEvento);
    createdEventIds.push(ev18Id);
    assert.equal(Number(ev18Row.rows[0].idEstadoEvento), 2, `EV18 debía aprobarse automáticamente (estado 2), fue ${ev18Row.rows[0].idEstadoEvento}`);
    console.log(`  ✓ EV18 creado y auto-aprobado (id=${ev18Id}, estado=2) con poster ${ev18Row.rows[0].poster}`);

    // Verificar en Cartelera (UI04) que EV18 aparece directo
    await driverBenitez.get(`${BASE_URL}/asistente/cartelera`);
    const ev18Card = await driverBenitez.wait(
      until.elementLocated(By.xpath(`//*[contains(normalize-space(), ${JSON.stringify(nombreEv18)})]`)),
      8000,
    );
    assert.equal(await ev18Card.isDisplayed(), true);
    console.log("  ✓ EV18 visible directamente en Cartelera (UI04)");

    // =========================================================================
    // PASO 3: Probar UI16 (Editar evento multi-actividad EV18 para agregar etiqueta)
    // =========================================================================
    console.log("Paso 3: Benitez abre UI16 para asignar etiqueta 'Tecnología' a EV18...");
    await driverBenitez.get(`${BASE_URL}/organizador/editar-evento-subeventos/${ev18Id}`);
    await driverBenitez.sleep(1500);
    const ui16Body = await driverBenitez.findElement(By.css("body")).getText();
    console.log("  Pantalla UI16 multi-actividad:\n" + ui16Body.slice(0, 600));
  } finally {
    try {
      for (const id of createdEventIds) {
        await db.query(
          `DELETE FROM "bitacoraEvento" WHERE "idSubEvento" IN (SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1)`,
          [id],
        );
        await db.query(`DELETE FROM "subEvento" WHERE "idEvento" = $1`, [id]);
        await db.query(`DELETE FROM evento WHERE "idEvento" = $1`, [id]);
      }
      await db.query(`DELETE FROM usuario WHERE correo = $1`, [benitezEmail]);
    } catch {
      // ignore cleanup
    }
    await db.end();
    await driverAdmin.quit();
    await driverBenitez.quit();
  }
}

runBenitezFlowSuite().catch((err) => {
  console.error("\nBenitez Flow E2E suite failed:", err);
  process.exit(1);
});
