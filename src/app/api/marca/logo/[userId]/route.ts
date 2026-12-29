export const runtime = "nodejs";

import { NextResponse } from "next/server";
import { leerLogo } from "@/lib/logo";

/** Un logo cambia pocas veces, y al cambiar cambia su dirección (`?v=`): se puede guardar en caché sin mostrar el anterior. */
const CACHE = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

const NO_HAY = () => new NextResponse(null, { status: 404, headers: { "Cache-Control": "public, max-age=60" } });

/**
 * GET /api/marca/logo/<id de la cuenta>: el logo vigente de esa cuenta, sin sesión (lo piden los correos, los PDF, el portal y las
 * impresiones). La persona que pregunta solo elige la CUENTA: qué archivo se lee lo dice la base de datos, nunca la petición, así que
 * por aquí no sale ningún otro archivo.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { userId } = await params;
  if (process.env.DEMO_MODE === "true" || !/^[A-Za-z0-9_-]{1,128}$/.test(userId)) return NO_HAY();
  try {
    const { db } = await import("@/lib/db");
    const cuenta = await db.user.findUnique({ where: { id: userId }, select: { logoBlobUrl: true } });
    const logo = cuenta?.logoBlobUrl ? await leerLogo(cuenta.logoBlobUrl) : null;
    if (!logo) return NO_HAY();
    return new NextResponse(logo.bytes, {
      headers: {
        "Content-Type": logo.tipo,
        "Content-Length": String(logo.bytes.byteLength),
        "Content-Disposition": "inline",
        "Cache-Control": CACHE,
        "X-Content-Type-Options": "nosniff",
        // Los correos y los PDF abiertos fuera de la app la piden desde otro origen.
        "Cross-Origin-Resource-Policy": "cross-origin",
        "Content-Security-Policy": "default-src 'none'; sandbox",
      },
    });
  } catch (error) {
    console.error("[api/marca/logo]", error instanceof Error ? error.message : error);
    return new NextResponse(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
