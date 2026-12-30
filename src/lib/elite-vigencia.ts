import { NextResponse } from "next/server";
import type { EliteSession } from "@/lib/elite-auth";

/** La respuesta para una petición que gasta (crear o reintentar un lote) de una cuenta Élite sin plan vigente; null si puede seguir. */
export function rechazoSinVigencia(elite: Pick<EliteSession, "sinVigencia">): NextResponse | null {
  return elite.sinVigencia ? NextResponse.json({ error: elite.sinVigencia, code: "sin_suscripcion" }, { status: 402 }) : null;
}
