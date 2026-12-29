/**
 * La marca de quien administra (empresa, logo y color) para los documentos. Todo el que arma un PDF la lee de aquí: la corrección de un
 * documento la olvidaba y la versión corregida salía sin el nombre ni el color de la empresa.
 */
export type MarcaDeDocumento = { companyName: string | null; logoUrl: string | null; brandColor: string | null };

export async function leerMarca(userId: string): Promise<MarcaDeDocumento> {
  const { db } = await import("@/lib/db");
  // Sin marca el documento sale igual (con los colores de SOPH.IA): un fallo aquí no puede tumbar la generación.
  const u = await db.user
    .findUnique({ where: { id: userId }, select: { company: true, logoUrl: true, brandColor: true } })
    .catch(() => null);
  return { companyName: u?.company ?? null, logoUrl: u?.logoUrl ?? null, brandColor: u?.brandColor ?? null };
}
