export const BANNER_HELP_TEXT =
  "Formatos permitidos: JPG, JPEG o PNG · Proporción 16:9 · Resolución mínima: 1280 x 720 px.";

/** Valida formato, resolución mínima (1280x720) y relación de aspecto 16:9 de un póster. */
export async function validarArchivoBanner(
  poster: File,
): Promise<string | null> {
  const tiposPermitidos = ["image/jpeg", "image/png"];
  const nombreValido = /\.(jpe?g|png)$/i.test(poster.name);
  if (!tiposPermitidos.includes(poster.type) && !nombreValido) {
    return "El banner debe estar en formato JPG, JPEG o PNG.";
  }

  try {
    const imagen = await createImageBitmap(poster);
    const { width, height } = imagen;
    imagen.close();

    const resolucionMinimaValida = width >= 1280 && height >= 720;
    const relacionAspecto = width / height;
    const es16Novenos = Math.abs(relacionAspecto - 16 / 9) <= 0.02;

    if (!resolucionMinimaValida) {
      return `El banner debe tener una resolución mínima de 1280 x 720 píxeles. La imagen seleccionada mide ${width} x ${height} píxeles.`;
    }
    if (!es16Novenos) {
      return `El banner debe mantener una relación de aspecto 16:9 (ej. 1280 x 720 o 1920 x 1080). La imagen seleccionada mide ${width} x ${height} píxeles.`;
    }
    return null;
  } catch {
    return "No se pudo leer la imagen del póster.";
  }
}
