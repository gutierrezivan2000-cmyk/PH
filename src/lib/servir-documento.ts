/**
 * Entrega al navegador un documento guardado en el almacenamiento PRIVADO: la URL guardada no abre sola, hay que leerla con la credencial
 * del servidor. Quien llama ya comprobó que la persona puede verlo; aquí se vuelve a comprobar que el archivo es de esa copropiedad.
 */
import { NextResponse } from "next/server";
import { blobEsDeLaCopropiedad } from "@/lib/documento-propiedad";
import { isAllowedBlobUrl } from "@/lib/blob-url";

/** Solo tipos que el navegador muestra sin riesgo. Lo demás (HTML, SVG, scripts…) se descarga: así no se ejecuta en nuestro origen. */
const EN_LINEA = new Set(["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp", "text/plain"]);

export type DocumentoAServir = { name: string | null; url: string; mimeType: string | null };

export async function servirDocumento(doc: DocumentoAServir, propertyId: string, duenoId: string): Promise<NextResponse> {
  if (!isAllowedBlobUrl(doc.url) || !blobEsDeLaCopropiedad(doc.url, propertyId, duenoId)) {
    return NextResponse.json({ error: "Ese documento no está disponible. Vuelve a subirlo desde Propiedades." }, { status: 404 });
  }
  const { get } = await import("@vercel/blob");
  const guardado = await get(doc.url, { access: "private" }).catch(() => null);
  // Lo de antes de que el almacenamiento fuera privado se lee con su URL.
  const cuerpo = guardado ? guardado.stream : await fetch(doc.url).then((r) => (r.ok ? r.body : null)).catch(() => null);
  if (!cuerpo) return NextResponse.json({ error: "No encontramos el archivo. Vuelve a subirlo desde Propiedades." }, { status: 404 });

  const enLinea = doc.mimeType !== null && EN_LINEA.has(doc.mimeType);
  const nombre = doc.name?.trim() || "documento";
  // La cabecera solo admite ASCII; `filename*` lleva el nombre de verdad, con tildes y eñes.
  const seguro = nombre.replace(/[^\w.\- ]+/g, "_").slice(0, 80);
  return new NextResponse(cuerpo as ReadableStream, {
    headers: {
      "Content-Type": enLinea ? doc.mimeType! : "application/octet-stream",
      "Content-Disposition": `${enLinea ? "inline" : "attachment"}; filename="${seguro}"; filename*=UTF-8''${encodeURIComponent(nombre.slice(0, 120))}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=600",
    },
  });
}
