import { createHash } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import type { DataSource } from 'typeorm';

function resolveTokenKey(tokenOrJti: string, jti?: string): string {
  if (jti && jti.trim().length > 0) {
    return jti.trim().slice(0, 100);
  }
  return createHash('sha256').update(tokenOrJti).digest('hex');
}

export async function registrarSesionActivaDb(
  dataSource: DataSource,
  idUsuario: number,
  jti: string,
): Promise<void> {
  await dataSource.query(
    `UPDATE usuario SET "jtiSesionActiva" = $1 WHERE "idUsuario" = $2`,
    [jti, idUsuario],
  );
}

export async function limpiarSesionActivaDb(
  dataSource: DataSource,
  idUsuario: number,
  jtiSiCoincide?: string,
): Promise<void> {
  if (jtiSiCoincide) {
    await dataSource.query(
      `UPDATE usuario SET "jtiSesionActiva" = NULL WHERE "idUsuario" = $1 AND "jtiSesionActiva" = $2`,
      [idUsuario, jtiSiCoincide],
    );
    return;
  }

  await dataSource.query(
    `UPDATE usuario SET "jtiSesionActiva" = NULL WHERE "idUsuario" = $1`,
    [idUsuario],
  );
}

export async function validarSesionActivaDb(
  dataSource: DataSource,
  idUsuario: number,
  jti?: string,
): Promise<void> {
  const rows: Array<{ estatus: boolean; jtiSesionActiva: string | null }> =
    await dataSource.query(
      `SELECT estatus, "jtiSesionActiva" FROM usuario WHERE "idUsuario" = $1 LIMIT 1`,
      [idUsuario],
    );

  const user = rows[0];
  if (!user || !user.estatus) {
    throw new ForbiddenException(
      'La cuenta se encuentra deshabilitada o no existe (HTTP 403).',
    );
  }

  if (!user.jtiSesionActiva || (jti && user.jtiSesionActiva !== jti)) {
    throw new ForbiddenException(
      'Tu sesión fue cerrada o reemplazada por otro inicio de sesión (HTTP 403).',
    );
  }
}

export async function revocarTokenUnicoDb(
  dataSource: DataSource,
  token: string,
  jti?: string,
  expUnixSec?: number,
): Promise<void> {
  const key = resolveTokenKey(token, jti);
  const expiraEn = expUnixSec
    ? new Date(expUnixSec * 1000)
    : new Date(Date.now() + 48 * 60 * 60 * 1000);

  await dataSource.query(
    `INSERT INTO "tokenRevocado" (jti, "expiraEn")
     VALUES ($1, $2)
     ON CONFLICT (jti) DO NOTHING`,
    [key, expiraEn],
  );

  // Opportunistic purge of expired revoked tokens to avoid unbounded table growth
  await dataSource.query(
    `DELETE FROM "tokenRevocado" WHERE "expiraEn" < NOW()`,
  );
}

export async function estaTokenRevocadoDb(
  dataSource: DataSource,
  token: string,
  jti?: string,
): Promise<boolean> {
  const key = resolveTokenKey(token, jti);
  const rows: Array<{ jti: string }> = await dataSource.query(
    `SELECT jti FROM "tokenRevocado" WHERE jti = $1 AND "expiraEn" >= NOW() LIMIT 1`,
    [key],
  );
  return rows.length > 0;
}
