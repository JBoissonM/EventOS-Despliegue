import { createHash } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import { TipoCuentaUsuario } from '@eventos/shared';
import type { DataSource } from 'typeorm';

export const MAX_SESIONES_SUBDIRECCION = 40;
const ACTIVE_SUBDIRECCION_JTIS = new Map<number, string[]>();

export function permiteMultiplesSesiones(tipoCuenta?: string): boolean {
  if (!tipoCuenta) return false;
  if (tipoCuenta === TipoCuentaUsuario.SUBDIRECCION) return true;
  const normalizado = tipoCuenta
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  return normalizado === 'subdireccion';
}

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
  tipoCuenta?: string,
): Promise<void> {
  if (permiteMultiplesSesiones(tipoCuenta)) {
    const existentes = ACTIVE_SUBDIRECCION_JTIS.get(idUsuario) ?? [];
    const vigentes = existentes.filter((id) => id !== jti);
    vigentes.push(jti);
    while (vigentes.length > MAX_SESIONES_SUBDIRECCION) {
      const evicted = vigentes.shift();
      if (evicted) {
        await revocarTokenUnicoDb(dataSource, evicted, evicted);
      }
    }
    ACTIVE_SUBDIRECCION_JTIS.set(idUsuario, vigentes);
  }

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
    const activos = ACTIVE_SUBDIRECCION_JTIS.get(idUsuario);
    if (activos) {
      const restantes = activos.filter((id) => id !== jtiSiCoincide);
      if (restantes.length > 0) {
        ACTIVE_SUBDIRECCION_JTIS.set(idUsuario, restantes);
      } else {
        ACTIVE_SUBDIRECCION_JTIS.delete(idUsuario);
      }
    }
    await dataSource.query(
      `UPDATE usuario SET "jtiSesionActiva" = NULL WHERE "idUsuario" = $1 AND "jtiSesionActiva" = $2`,
      [idUsuario, jtiSiCoincide],
    );
    return;
  }

  ACTIVE_SUBDIRECCION_JTIS.delete(idUsuario);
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
  const rows: Array<{
    estatus: boolean;
    jtiSesionActiva: string | null;
    tipoCuenta: string | null;
  }> = await dataSource.query(
    `SELECT estatus, "jtiSesionActiva", "tipoCuenta" FROM usuario WHERE "idUsuario" = $1 LIMIT 1`,
    [idUsuario],
  );

  const user = rows[0];
  if (!user || !user.estatus) {
    throw new ForbiddenException(
      'La cuenta se encuentra deshabilitada o no existe (HTTP 403).',
    );
  }

  if (jti && (await estaTokenRevocadoDb(dataSource, jti, jti))) {
    throw new ForbiddenException(
      'Tu sesión fue cerrada o reemplazada por otro inicio de sesión (HTTP 403).',
    );
  }

  if (permiteMultiplesSesiones(user.tipoCuenta ?? undefined)) {
    return;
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
