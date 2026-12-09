import assert from "node:assert/strict";
import net from "node:net";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { Client } from "../../apps/backend/node_modules/pg";

interface CapturedEmail {
  to: string[];
  raw: string;
  subject: string;
  body: string;
}

function decodeMimeWord(input: string): string {
  return input.replace(/=\?UTF-8\?([QB])\?([^?]+)\?=/gi, (_m, enc, text) => {
    if (enc.toUpperCase() === "B") {
      return Buffer.from(text, "base64").toString("utf8");
    }
    const qp = text.replace(/_/g, " ").replace(/=([0-9A-F]{2})/gi, (_m2: string, hex: string) =>
      String.fromCharCode(parseInt(hex, 16)),
    );
    return Buffer.from(qp, "latin1").toString("utf8");
  });
}

function decodeQuotedPrintable(input: string): string {
  const unwrapped = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < unwrapped.length; i++) {
    if (unwrapped[i] === "=" && /^[0-9A-F]{2}$/i.test(unwrapped.slice(i + 1, i + 3))) {
      bytes.push(parseInt(unwrapped.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(unwrapped.charCodeAt(i));
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

function createLocalSmtpServer(port: number) {
  const emails: CapturedEmail[] = [];

  const server = net.createServer((socket) => {
    let buffer = "";
    let inData = false;
    let dataBuffer = "";
    let rcptTo: string[] = [];

    socket.write("220 localhost ESMTP LocalCapture\r\n");

    socket.on("data", (chunk) => {
      buffer += chunk.toString("utf8");

      while (true) {
        if (inData) {
          const endIdx = buffer.indexOf("\r\n.\r\n");
          if (endIdx === -1) {
            break;
          }
          dataBuffer += buffer.slice(0, endIdx);
          buffer = buffer.slice(endIdx + 5);
          inData = false;

          const headerEnd = dataBuffer.indexOf("\r\n\r\n");
          const headersRaw = headerEnd >= 0 ? dataBuffer.slice(0, headerEnd) : "";
          const bodyRaw = headerEnd >= 0 ? dataBuffer.slice(headerEnd + 4) : dataBuffer;
          const unfoldedHeaders = headersRaw.replace(/\r?\n[ \t]+/g, " ");
          const subjectMatch = unfoldedHeaders.match(/^Subject:\s*(.*)$/im);
          const subject = subjectMatch ? decodeMimeWord(subjectMatch[1].trim()) : "";
          const isBase64 = /Content-Transfer-Encoding:\s*base64/i.test(unfoldedHeaders);
          const isQp = /Content-Transfer-Encoding:\s*quoted-printable/i.test(unfoldedHeaders);
          const body = isBase64
            ? Buffer.from(bodyRaw.replace(/\s+/g, ""), "base64").toString("utf8")
            : isQp
              ? decodeQuotedPrintable(bodyRaw)
              : bodyRaw;

          emails.push({
            to: [...rcptTo],
            raw: dataBuffer,
            subject,
            body,
          });
          dataBuffer = "";
          rcptTo = [];
          socket.write("250 OK\r\n");
        } else {
          const lineEnd = buffer.indexOf("\r\n");
          if (lineEnd === -1) break;
          const line = buffer.slice(0, lineEnd);
          buffer = buffer.slice(lineEnd + 2);
          const upper = line.toUpperCase();

          if (upper.startsWith("EHLO") || upper.startsWith("HELO")) {
            socket.write("250-localhost\r\n250 AUTH PLAIN LOGIN\r\n");
          } else if (upper.startsWith("AUTH")) {
            socket.write("235 Authentication succeeded\r\n");
          } else if (upper.startsWith("MAIL FROM:")) {
            rcptTo = [];
            socket.write("250 OK\r\n");
          } else if (upper.startsWith("RCPT TO:")) {
            const match = line.match(/<([^>]+)>/);
            if (match) rcptTo.push(match[1].toLowerCase());
            socket.write("250 OK\r\n");
          } else if (upper === "DATA") {
            inData = true;
            dataBuffer = "";
            socket.write("354 Start mail input\r\n");
          } else if (upper === "QUIT") {
            socket.write("221 Bye\r\n");
            socket.end();
          } else if (upper === "RSET" || upper === "NOOP") {
            socket.write("250 OK\r\n");
          } else {
            socket.write("250 OK\r\n");
          }
        }
      }
    });
  });

  return {
    emails,
    start: () =>
      new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => resolve());
      }),
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
      }),
  };
}

async function waitForHealth(apiUrl: string, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${apiUrl}/eventos`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`Backend no respondió en ${apiUrl} tras ${timeoutMs}ms`);
}

async function waitForEmails(
  emails: CapturedEmail[],
  predicate: (list: CapturedEmail[]) => boolean,
  timeoutMs = 8000,
) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (predicate(emails)) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(
    `Timeout esperando correos esperados. Capturados (${emails.length}): ` +
      JSON.stringify(emails.map((e) => ({ to: e.to, subject: e.subject }))),
  );
}

async function loginApi(apiUrl: string, correo: string, contrasena: string): Promise<string> {
  const res = await fetch(`${apiUrl}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ correo, contrasena }),
  });
  const text = await res.text();
  assert.equal(res.ok, true, `Login falló para ${correo}: ${res.status} ${text}`);
  const data = JSON.parse(text);
  return data.access_token;
}

function getPosterBytes(): Uint8Array {
  const posterPath = path.resolve(
    process.cwd(),
    "apps/frontend/public/posters/poster-evento-1.jpg",
  );
  if (fs.existsSync(posterPath)) {
    return new Uint8Array(fs.readFileSync(posterPath));
  }
  return new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);
}

async function createAndApproveEvent(
  apiUrl: string,
  orgToken: string,
  subToken: string | null,
  posterBytes: Uint8Array,
  opts: {
    nombre: string;
    idRecinto: number;
    fecha: string;
    horaInicio: string;
    horaFin: string;
    idModalidadAcceso: number;
    cupoMaximo?: number;
  },
): Promise<{ idEvento: number }> {
  const form = new FormData();
  form.append("nombre", opts.nombre);
  form.append("descripcion", "Evento de prueba E2E de recintos y correos.");
  form.append("justificacion", "Validación automática local de correos y cancelaciones.");
  form.append("idAlcance", "1");
  form.append("poster", new Blob([posterBytes], { type: "image/jpeg" }), "poster.jpg");
  form.append(
    "subeventos",
    JSON.stringify([
      {
        nombre: `Actividad ${opts.nombre}`,
        descripcion: "Sesión de prueba",
        idRecinto: opts.idRecinto,
        fecha: opts.fecha,
        horaInicio: opts.horaInicio,
        horaFin: opts.horaFin,
        idModalidadAcceso: opts.idModalidadAcceso,
        ...(opts.cupoMaximo !== undefined ? { cupoMaximo: opts.cupoMaximo } : {}),
      },
    ]),
  );

  const createRes = await fetch(`${apiUrl}/solicitudes`, {
    method: "POST",
    headers: { Authorization: `Bearer ${orgToken}` },
    body: form,
  });
  const createTxt = await createRes.text();
  assert.equal(createRes.ok, true, `Crear solicitud falló: ${createRes.status} ${createTxt}`);
  const parsedCreate = JSON.parse(createTxt);
  const idEvento = Number(parsedCreate.idEvento ?? parsedCreate.evento?.idEvento);
  assert.equal(Number.isInteger(idEvento) && idEvento > 0, true, `idEvento inválido en respuesta: ${createTxt}`);

  if (subToken) {
    const aprRes = await fetch(`${apiUrl}/solicitudes/${idEvento}/aprobar`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${subToken}` },
    });
    const aprTxt = await aprRes.text();
    assert.equal(aprRes.ok, true, `Aprobar solicitud ${idEvento} falló: ${aprRes.status} ${aprTxt}`);
  }

  return { idEvento };
}

async function runSuite() {
  const SMTP_PORT = 10255;
  const BACKEND_PORT = 3015;
  const API_URL = `http://127.0.0.1:${BACKEND_PORT}/api`;

  const envFile = path.resolve(process.cwd(), "apps/backend/.env");
  const envVars: Record<string, string> = {};
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m) envVars[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
    }
  }

  const smtp = createLocalSmtpServer(SMTP_PORT);
  await smtp.start();
  console.log(`✓ Servidor SMTP local de captura iniciado en 127.0.0.1:${SMTP_PORT}`);

  const backendProc: ChildProcess = spawn("bun", ["src/main.ts"], {
    cwd: path.resolve(process.cwd(), "apps/backend"),
    env: {
      ...process.env,
      ...envVars,
      PORT: String(BACKEND_PORT),
      SMTP_HOST: "127.0.0.1",
      SMTP_PORT: String(SMTP_PORT),
      SMTP_USER: "qa@eventos.local",
      SMTP_PASS: "qa-pass",
      SMTP_FROM: "qa@eventos.local",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const db = new Client({
    host: envVars.DB_HOST || "localhost",
    port: Number(envVars.DB_PORT || 5432),
    user: envVars.DB_USER || "postgres",
    password: envVars.DB_PASSWORD || "postgres",
    database: envVars.DB_NAME || "eventos",
  });
  await db.connect();

  const createdEventIds: number[] = [];
  let origSala14Estado: number | null = null;
  let origLabEstado: number | null = null;
  let origLabAforo: number | null = null;
  let origLabEquipos: Array<{ idEstadoEquipo: number; estado: boolean }> = [];

  try {
    await waitForHealth(API_URL);
    console.log(`✓ Backend temporal levantado en ${API_URL} apuntando a SMTP local`);

    const SALA_14 = 4;
    const LAB_TEST = 6; // Laboratorio 2107

    const rSala = await db.query(`SELECT "idEstadoRecinto" FROM recinto WHERE "idRecinto" = $1`, [SALA_14]);
    origSala14Estado = Number(rSala.rows[0].idEstadoRecinto);
    const rLab = await db.query(`SELECT "idEstadoRecinto", aforo FROM recinto WHERE "idRecinto" = $1`, [LAB_TEST]);
    origLabEstado = Number(rLab.rows[0].idEstadoRecinto);
    origLabAforo = Number(rLab.rows[0].aforo);
    const rEq = await db.query(
      `SELECT "idEstadoEquipo", estado FROM "estadoEquipo" WHERE "idRecinto" = $1 ORDER BY "numeroEquipo" ASC`,
      [LAB_TEST],
    );
    origLabEquipos = rEq.rows.map((row: any) => ({
      idEstadoEquipo: Number(row.idEstadoEquipo),
      estado: Boolean(row.estado),
    }));

    // Asegurar recintos habilitados y limpiar residuos previos de esta suite
    await db.query(`UPDATE recinto SET "idEstadoRecinto" = 1 WHERE "idRecinto" IN ($1, $2)`, [SALA_14, LAB_TEST]);
    await db.query(`
      DELETE FROM "asistenteEvento"
      WHERE "idSubEvento" IN (
        SELECT se."idSubEvento" FROM "subEvento" se
        INNER JOIN evento e ON e."idEvento" = se."idEvento"
        WHERE e.nombre LIKE 'QA Recinto %' OR e.nombre LIKE 'QA Lab %'
      )
    `);
    await db.query(`
      DELETE FROM "bitacoraEvento"
      WHERE "idEvento" IN (
        SELECT "idEvento" FROM evento WHERE nombre LIKE 'QA Recinto %' OR nombre LIKE 'QA Lab %'
      )
    `);
    await db.query(`
      DELETE FROM "subEvento"
      WHERE "idEvento" IN (
        SELECT "idEvento" FROM evento WHERE nombre LIKE 'QA Recinto %' OR nombre LIKE 'QA Lab %'
      )
    `);
    await db.query(`DELETE FROM evento WHERE nombre LIKE 'QA Recinto %' OR nombre LIKE 'QA Lab %'`);

    const adminToken = await loginApi(API_URL, "admin@ipn.mx", "Admin123!");
    const subToken = await loginApi(API_URL, "subdireccion@ipn.mx", "Admin123!");
    const orgToken = await loginApi(API_URL, "organizador@ipn.mx", "Admin123!");
    const asis1Token = await loginApi(API_URL, "estudiante@ipn.mx", "Admin123!");
    const asis2Token = await loginApi(API_URL, "diego.martinezg@alumno.ipn.mx", "Admin123!");
    const posterBytes = getPosterBytes();
    const suffix = String(Date.now()).slice(-6);

    // =========================================================================
    // CASO 1: Inhabilitar recinto cancela eventos (publicado + pendiente),
    // cancela boletos y envía correos diferenciados a organizador y asistente
    // =========================================================================
    console.log("\n[CASO 1] Inhabilitar Sala 14 con evento publicado + boleto + evento pendiente...");
    const ev1 = await createAndApproveEvent(API_URL, orgToken, subToken, posterBytes, {
      nombre: `QA Recinto Publicado ${suffix}`,
      idRecinto: SALA_14,
      fecha: "2026-12-16",
      horaInicio: "10:00",
      horaFin: "11:30",
      idModalidadAcceso: 2, // REGISTRO_SIMPLE
    });
    createdEventIds.push(ev1.idEvento);

    const ev1Pend = await createAndApproveEvent(API_URL, orgToken, null, posterBytes, {
      nombre: `QA Recinto Pendiente ${suffix}`,
      idRecinto: SALA_14,
      fecha: "2026-12-17",
      horaInicio: "10:00",
      horaFin: "11:30",
      idModalidadAcceso: 2,
    });
    createdEventIds.push(ev1Pend.idEvento);

    const sub1Row = await db.query(`SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1`, [ev1.idEvento]);
    const sub1Id = Number(sub1Row.rows[0].idSubEvento);

    const res1 = await fetch(`${API_URL}/reservations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${asis1Token}` },
      body: JSON.stringify({ idSubEvento: sub1Id }),
    });
    assert.equal(res1.ok, true, `Reserva caso 1 falló: ${res1.status} ${await res1.text()}`);

    // Limpiar correos previos (confirmación de reserva / dictamen)
    await new Promise((r) => setTimeout(r, 300));
    smtp.emails.length = 0;

    const disSalaRes = await fetch(`${API_URL}/espacios/${SALA_14}/estado`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ idEstadoRecinto: 2 }),
    });
    assert.equal(disSalaRes.ok, true, `Deshabilitar Sala 14 falló: ${disSalaRes.status}`);

    await waitForEmails(smtp.emails, (list) => {
      const orgMail = list.some(
        (m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Recinto Publicado ${suffix}`),
      );
      const asisMail = list.some(
        (m) => m.to.includes("estudiante@ipn.mx") && m.subject.includes(`QA Recinto Publicado ${suffix}`),
      );
      return orgMail && asisMail;
    });

    const c1OrgMail = smtp.emails.find(
      (m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Recinto Publicado ${suffix}`),
    )!;
    const c1AsisMail = smtp.emails.find(
      (m) => m.to.includes("estudiante@ipn.mx") && m.subject.includes(`QA Recinto Publicado ${suffix}`),
    )!;

    assert.match(c1OrgMail.subject, /recinto inhabilitado/i);
    assert.match(c1OrgMail.body, /Solicitar evento/i);
    assert.match(c1AsisMail.subject, /espacio inhabilitado/i);
    assert.match(c1AsisMail.body, /Sala 14/i);

    const c1EvDb = await db.query(
      `SELECT "idEvento", "idEstadoEvento" FROM evento WHERE "idEvento" = ANY($1::int[])`,
      [[ev1.idEvento, ev1Pend.idEvento]],
    );
    for (const row of c1EvDb.rows) {
      assert.equal(Number(row.idEstadoEvento), 4, `Evento ${row.idEvento} debió quedar CANCELADO (4)`);
    }
    const c1BolDb = await db.query(
      `SELECT b."idEstadoBoleto" FROM boleto b INNER JOIN "asistenteEvento" ae ON ae."idBoleto" = b."idBoleto" WHERE ae."idSubEvento" = $1`,
      [sub1Id],
    );
    assert.equal(Number(c1BolDb.rows[0].idEstadoBoleto), 3, "Boleto caso 1 debió quedar CANCELADO (3)");
    console.log(`  ✓ PASS Caso 1: ambos eventos cancelados, boleto cancelado y correos verificados:`);
    console.log(`    - Organizador: "${c1OrgMail.subject}"`);
    console.log(`    - Asistente:   "${c1AsisMail.subject}"`);

    // =========================================================================
    // CASO 2: Deshabilitar 1 equipo en Lab 2107 con cupoMaximo MENOR al nuevo aforo
    // -> Avisa al organizador, NO cancela boletos
    // =========================================================================
    console.log("\n[CASO 2] Deshabilitar 1 equipo en Lab 2107 con cupo menor al nuevo aforo...");
    // Dejar exactamente 3 equipos habilitados en Lab 2107
    const eqIds = origLabEquipos.map((e) => e.idEstadoEquipo);
    assert.equal(eqIds.length >= 3, true, "Se requieren al menos 3 equipos en Lab 2107");
    await db.query(`UPDATE "estadoEquipo" SET estado = false WHERE "idRecinto" = $1`, [LAB_TEST]);
    await db.query(`UPDATE "estadoEquipo" SET estado = true WHERE "idEstadoEquipo" = ANY($1::int[])`, [eqIds.slice(0, 3)]);
    await db.query(`UPDATE recinto SET aforo = 3, "idEstadoRecinto" = 1 WHERE "idRecinto" = $1`, [LAB_TEST]);

    const ev2 = await createAndApproveEvent(API_URL, orgToken, subToken, posterBytes, {
      nombre: `QA Lab Cupo Menor ${suffix}`,
      idRecinto: LAB_TEST,
      fecha: "2026-12-18",
      horaInicio: "10:00",
      horaFin: "11:30",
      idModalidadAcceso: 3, // QR_GENERAL
      cupoMaximo: 2,
    });
    createdEventIds.push(ev2.idEvento);
    const sub2Row = await db.query(`SELECT "idSubEvento" FROM "subEvento" WHERE "idEvento" = $1`, [ev2.idEvento]);
    const sub2Id = Number(sub2Row.rows[0].idSubEvento);

    const res2 = await fetch(`${API_URL}/reservations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${asis1Token}` },
      body: JSON.stringify({ idSubEvento: sub2Id }),
    });
    assert.equal(res2.ok, true, `Reserva caso 2 falló: ${res2.status} ${await res2.text()}`);

    await new Promise((r) => setTimeout(r, 300));
    smtp.emails.length = 0;

    // Deshabilitar equipo #3 -> aforo baja de 3 a 2 (cupoMaximo sigue en 2, 1 boleto vigente)
    const disEq2 = await fetch(`${API_URL}/espacios/${LAB_TEST}/equipos/${eqIds[2]}/estado`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ estado: false }),
    });
    const disEq2Body = await disEq2.json();
    assert.equal(disEq2.ok, true);
    assert.equal(disEq2Body.aforo, 2);

    await waitForEmails(smtp.emails, (list) =>
      list.some((m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`)),
    );
    await new Promise((r) => setTimeout(r, 400));

    const c2OrgMail = smtp.emails.find(
      (m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
    )!;
    const c2AsisCancelMail = smtp.emails.find((m) => m.to.includes("estudiante@ipn.mx"));
    assert.equal(c2AsisCancelMail, undefined, "No debe cancelar ni enviar correo al asistente si no excede cupo");
    assert.match(c2OrgMail.body, /no se vieron afectados/i);

    const c2BolDb = await db.query(
      `SELECT b."idEstadoBoleto" FROM boleto b INNER JOIN "asistenteEvento" ae ON ae."idBoleto" = b."idBoleto" WHERE ae."idSubEvento" = $1`,
      [sub2Id],
    );
    assert.equal(Number(c2BolDb.rows[0].idEstadoBoleto), 1, "El boleto debía seguir VALIDO (1)");
    console.log(`  ✓ PASS Caso 2: aforo=2, boletosCancelados=0, correo al organizador: "${c2OrgMail.subject}"`);

    // =========================================================================
    // CASO 3: Evento lleno al cupo máximo (2/2) y se deshabilita 1 equipo (aforo 2 -> 1)
    // -> Cancela boleto del ÚLTIMO asistente registrado y notifica a organizador y último asistente
    // =========================================================================
    console.log("\n[CASO 3] Llenando evento a cupo máximo (2/2) y deshabilitando 1 equipo (2 -> 1)...");
    const res3 = await fetch(`${API_URL}/reservations`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${asis2Token}` },
      body: JSON.stringify({ idSubEvento: sub2Id }),
    });
    assert.equal(res3.ok, true, `Reserva del segundo asistente falló: ${res3.status} ${await res3.text()}`);

    await new Promise((r) => setTimeout(r, 300));
    smtp.emails.length = 0;

    // Deshabilitar equipo #2 -> aforo baja de 2 a 1
    const disEq3 = await fetch(`${API_URL}/espacios/${LAB_TEST}/equipos/${eqIds[1]}/estado`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ estado: false }),
    });
    const disEq3Body = await disEq3.json();
    assert.equal(disEq3.ok, true);
    assert.equal(disEq3Body.aforo, 1);
    assert.equal(disEq3Body.boletosCancelados >= 1, true);

    await waitForEmails(smtp.emails, (list) => {
      const orgMail = list.some(
        (m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
      );
      const lastAsisMail = list.some(
        (m) => m.to.includes("diego.martinezg@alumno.ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
      );
      return orgMail && lastAsisMail;
    });

    const c3OrgMail = smtp.emails.find(
      (m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
    )!;
    const c3LastMail = smtp.emails.find(
      (m) => m.to.includes("diego.martinezg@alumno.ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
    )!;
    const c3FirstMail = smtp.emails.find((m) => m.to.includes("estudiante@ipn.mx"));
    assert.equal(c3FirstMail, undefined, "El primer asistente NO debía ser cancelado ni notificado");
    assert.match(c3LastMail.subject, /falla en equipo/i);
    assert.match(c3LastMail.body, /falla en un equipo de cómputo/i);
    assert.match(c3OrgMail.body, /1<\/strong> boleto/i);

    const c3Boletos = await db.query(
      `SELECT u.correo, b."idEstadoBoleto"
       FROM boleto b
       INNER JOIN "asistenteEvento" ae ON ae."idBoleto" = b."idBoleto"
       INNER JOIN usuario u ON u."idUsuario" = ae."idUsuario"
       WHERE ae."idSubEvento" = $1`,
      [sub2Id],
    );
    const byEmail = new Map(c3Boletos.rows.map((r: any) => [r.correo, Number(r.idEstadoBoleto)]));
    assert.equal(byEmail.get("estudiante@ipn.mx"), 1, "Primer asistente debió conservar boleto VALIDO (1)");
    assert.equal(byEmail.get("diego.martinezg@alumno.ipn.mx"), 3, "Último asistente debió quedar CANCELADO (3)");
    console.log(`  ✓ PASS Caso 3: primer asistente VALIDO (1), último asistente CANCELADO (3)`);
    console.log(`    - Organizador:     "${c3OrgMail.subject}"`);
    console.log(`    - Último asistente:"${c3LastMail.subject}"`);

    // =========================================================================
    // CASO 4: Deshabilitar el ÚLTIMO equipo (aforo 1 -> 0)
    // -> Inhabilita Lab 2104, cancela evento y boleto restante, notifica a ambos
    // =========================================================================
    console.log("\n[CASO 4] Deshabilitando el ÚLTIMO equipo (1 -> 0)...");
    smtp.emails.length = 0;

    const disEq4 = await fetch(`${API_URL}/espacios/${LAB_TEST}/equipos/${eqIds[0]}/estado`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ estado: false }),
    });
    const disEq4Body = await disEq4.json();
    assert.equal(disEq4.ok, true);
    assert.equal(disEq4Body.aforo, 0);
    assert.equal(disEq4Body.idEstadoRecinto, 2);
    assert.equal(disEq4Body.eventosCancelados >= 1, true);

    await waitForEmails(smtp.emails, (list) => {
      const orgMail = list.some(
        (m) => m.to.includes("organizador@ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
      );
      const remAsisMail = list.some(
        (m) => m.to.includes("estudiante@ipn.mx") && m.subject.includes(`QA Lab Cupo Menor ${suffix}`),
      );
      return orgMail && remAsisMail;
    });

    const c4Ev = await db.query(`SELECT "idEstadoEvento" FROM evento WHERE "idEvento" = $1`, [ev2.idEvento]);
    assert.equal(Number(c4Ev.rows[0].idEstadoEvento), 4, "Evento debió cancelarse al llegar a 0 equipos");
    console.log(`  ✓ PASS Caso 4: Lab 2104 INHABILITADO, evento CANCELADO y correos enviados a organizador + asistente restante`);

    console.log("\n=== SUITE COMPLETA DE RECINTOS, EQUIPOS Y CORREOS: 4/4 PASS ===");
  } finally {
    try {
      if (origSala14Estado !== null) {
        await db.query(`UPDATE recinto SET "idEstadoRecinto" = $1 WHERE "idRecinto" = 4`, [origSala14Estado]);
      }
      if (origLabEquipos.length > 0) {
        for (const eq of origLabEquipos) {
          await db.query(`UPDATE "estadoEquipo" SET estado = $1 WHERE "idEstadoEquipo" = $2`, [
            eq.estado,
            eq.idEstadoEquipo,
          ]);
        }
      }
      if (origLabEstado !== null && origLabAforo !== null) {
        await db.query(`UPDATE recinto SET "idEstadoRecinto" = $1, aforo = $2 WHERE "idRecinto" = 6`, [
          origLabEstado,
          origLabAforo,
        ]);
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
        await db.query(`DELETE FROM "subEvento" WHERE "idEvento" = ANY($1::int[])`, [createdEventIds]);
        await db.query(`DELETE FROM evento WHERE "idEvento" = ANY($1::int[])`, [createdEventIds]);
      }
    } catch {
      // ignore cleanup errors
    }
    await db.end();
    backendProc.kill("SIGTERM");
    await smtp.stop();
  }
}

runSuite().catch((err) => {
  console.error("\nSuite recintosEquiposCorreos falló:", err);
  process.exit(1);
});
