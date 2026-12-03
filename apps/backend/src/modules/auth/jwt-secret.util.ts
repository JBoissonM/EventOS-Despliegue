const DEV_FALLBACK_JWT_SECRET = 'dev_only_jwt_secret_do_not_use_in_prod';

/**
 * Returns the JWT signing/verification secret.
 * Fails fast in production if JWT_PASS is missing or too short so tokens
 * can never be forged using a hardcoded fallback secret.
 */
export function getJwtSecret(): string {
  const configured = process.env.JWT_PASS?.trim();
  if (configured) {
    if (process.env.NODE_ENV === 'production' && configured.length < 16) {
      throw new Error(
        'FATAL: JWT_PASS debe tener al menos 16 caracteres en producción.',
      );
    }
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'FATAL: La variable de entorno JWT_PASS es obligatoria en producción.',
    );
  }

  return DEV_FALLBACK_JWT_SECRET;
}
