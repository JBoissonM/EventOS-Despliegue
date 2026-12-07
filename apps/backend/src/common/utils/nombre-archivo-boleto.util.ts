const MAX_LONGITUD_SUBEVENTO_EN_ARCHIVO = 50;

/**
 * Nombre descriptivo para el PDF del boleto: Boleto-EventOS-{subevento}-{idBoleto}.pdf
 * Se usa en la descarga (Content-Disposition) y en el adjunto del correo de confirmación.
 * Solo deja letras y números ASCII separados por guiones (sin acentos, comillas ni
 * caracteres prohibidos en Windows) para que el header Content-Disposition sea válido.
 * Archivo sin dependencias a propósito: lo importan ticket-pdf.service y mail.service,
 * y así no se crea una importación circular entre servicios.
 * Mantener igual que apps/frontend/src/features/tickets/utils/nombreArchivoBoleto.ts
 */
export function construirNombreArchivoBoleto(
  nombreSubEvento: string | null | undefined,
  idBoleto: number,
): string {
  const subEvento = (nombreSubEvento ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_LONGITUD_SUBEVENTO_EN_ARCHIVO)
    .replace(/-+$/, '');
  return `Boleto-EventOS-${subEvento || 'Actividad'}-${idBoleto}.pdf`;
}
