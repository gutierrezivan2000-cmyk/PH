export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { MAX_BYTES_AVISO, lineaDeFallo } from "@/lib/fallos-de-pantalla";
import { leerCuerpoAcotado } from "@/lib/meetings/cuerpo";

/**
 * Registro de los fallos de dibujo del navegador (los manda PantallaDeFallo). Sin esto, una pantalla caída en producción no deja
 * rastro en Vercel.
 *
 * No pide sesión, porque también falla el portal del residente; así que todo lo que llega es hostil. Reglas:
 *  - Responde SIEMPRE 204: nada de esto puede molestar a una pantalla que ya falló.
 *  - Solo JSON (desde otro sitio, el navegador pediría un permiso CORS que aquí no se da) y como mucho 2 KB.
 *  - Límite por IP: pasado el tope se descarta en silencio.
 *  - Una sola línea de registro, con lo que deja pasar src/lib/fallos-de-pantalla.ts: ni correos, ni nombres, ni tokens.
 */

// De sobra para una persona que recarga varias veces y para una oficina que comparte IP; corto para quien inunde.
const LIMITE = { max: 20, windowMs: 60 * 1000 };

const SIN_CONTENIDO = () => new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });

export async function POST(req: NextRequest) {
  try {
    // 1) Lo barato primero, antes de tocar la base: tipo de contenido y tamaño declarado.
    const tipo = (req.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (tipo !== "application/json" || Number(req.headers.get("content-length")) > MAX_BYTES_AVISO) return SIN_CONTENIDO();

    // 2) Freno por IP. En demo no hay base donde contar. Sin failClosed, al contrario que /api/csp-report: con la base caída fallan
    //    las pantallas, y es cuando más falta hace el registro.
    if (process.env.DEMO_MODE !== "true") {
      const { rateLimit, clientIp } = await import("@/lib/rate-limit");
      const rl = await rateLimit(`fallo-pantalla:ip:${clientIp(req)}`, LIMITE);
      if (!rl.allowed) return SIN_CONTENIDO();
    }

    // 3) Cuerpo acotado (Content-Length puede faltar o mentir) → una línea de registro.
    const cuerpo = await leerCuerpoAcotado(req, MAX_BYTES_AVISO);
    if (cuerpo === null || cuerpo === "excede") return SIN_CONTENIDO();
    const linea = lineaDeFallo(new TextDecoder().decode(cuerpo));
    if (linea) console.error(linea);
  } catch {
    // Un aviso que no se pudo procesar no merece una respuesta distinta.
  }
  return SIN_CONTENIDO();
}
