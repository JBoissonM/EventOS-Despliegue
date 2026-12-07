const MAX_LONGITUD_SUBEVENTO_EN_ARCHIVO = 50;

/**
 * Nombre descriptivo para la descarga del boleto: Boleto-EventOS-{subevento}-{idBoleto}.pdf
 * Solo deja letras y números ASCII separados por guiones (sin acentos, comillas ni
 * caracteres prohibidos en Windows).
 * Mantener igual que construirNombreArchivoBoleto en
 * apps/backend/src/modules/reservas/services/ticket-pdf.service.ts
 */
export function construirNombreArchivoBoleto(
  nombreSubEvento: string | null | undefined,
  idBoleto: number,
): string {
  const subEvento = (nombreSubEvento ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_LONGITUD_SUBEVENTO_EN_ARCHIVO)
    .replace(/-+$/, "");
  return `Boleto-EventOS-${subEvento || "Actividad"}-${idBoleto}.pdf`;
}
