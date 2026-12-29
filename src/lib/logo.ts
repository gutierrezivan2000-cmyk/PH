/**
 * El logo de quien administra.
 *
 * El archivo se guarda privado, como todo lo demás (el almacén no admite archivos públicos: subirlo así fallaba siempre). Pero el logo
 * tiene que verse sin sesión: en los correos, los PDF, el portal de residentes y las impresiones. Lo sirve /api/marca/logo/<id de la
 * cuenta>, que entrega SOLO el logo vigente de esa cuenta, y esa dirección absoluta es la que se guarda en `User.logoUrl`: así ninguna
 * de esas pantallas cambia. El archivo va en `User.logoBlobUrl`. Los logos públicos de antes siguen valiendo tal cual.
 */
import { createHash } from "node:crypto";
import { urlBase } from "@/lib/app-url";
import { isAllowedBlobUrl } from "@/lib/blob-url";
import { PREFIJO_SUBIDAS, rutaDeBlob } from "@/lib/blob-owner";

export const MAX_BYTES_DE_LOGO = 4 * 1024 * 1024;

/** ¿El archivo está en un almacén privado? (Los públicos se muestran con su propia dirección.) */
export function esBlobPrivado(url: string): boolean {
  if (!isAllowedBlobUrl(url)) return false;
  return new URL(url).hostname.endsWith(".private.blob.vercel-storage.com");
}

/** Dirección pública del logo. `v` cambia con cada logo nuevo: quien tenga el anterior en caché pide el nuevo. */
export function direccionDelLogo(userId: string, blobUrl: string, base: string = urlBase()): string {
  const v = createHash("sha256").update(blobUrl).digest("hex").slice(0, 10);
  return `${base}/api/marca/logo/${encodeURIComponent(userId)}?v=${v}`;
}

/**
 * El tipo sale de los primeros bytes, no de lo que declaró el navegador: esta ruta es pública y vive en nuestro dominio, así que un
 * HTML o un SVG con script disfrazados de .png no pueden salir de ella.
 */
export function tipoDeImagen(bytes: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | null {
  const es = (firma: number[], desde = 0) => firma.every((b, i) => bytes[desde + i] === b);
  if (es([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (es([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (es([0x52, 0x49, 0x46, 0x46]) && es([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  return null;
}

/** Lee el archivo del logo. Null si no está, no salió de una carpeta de subidas, pesa de más o no es una imagen de las que admitimos. */
export async function leerLogo(blobUrl: string): Promise<{ bytes: Uint8Array<ArrayBuffer>; tipo: string } | null> {
  if (!esBlobPrivado(blobUrl) || !rutaDeBlob(blobUrl)?.startsWith(`${PREFIJO_SUBIDAS}/`)) return null;
  const { get } = await import("@vercel/blob");
  const r = await get(blobUrl, { access: "private" }).catch(() => null);
  if (!r?.stream) return null;
  if ((r.blob?.size ?? 0) > MAX_BYTES_DE_LOGO) return null;
  const bytes = new Uint8Array(await new Response(r.stream).arrayBuffer());
  if (bytes.byteLength > MAX_BYTES_DE_LOGO) return null;
  const tipo = tipoDeImagen(bytes);
  return tipo ? { bytes, tipo } : null;
}
