export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { verifyTransaction } from "@/lib/epayco";
import { aplicarPagoDeSuscripcion, pagoEnCurso } from "@/lib/pagos-suscripcion";
import { rateLimit } from "@/lib/rate-limit";

/**
 * La pantalla a la que vuelve la persona después de pagar pregunta aquí por su transacción. Si ePayco dice que está aprobada y es de
 * una orden SUYA, el plan se activa en el acto, sin esperar el aviso (que puede tardar o no llegar).
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const ritmo = await rateLimit(`epayco-verificar:${session.user.id}`, { max: 30, windowMs: 10 * 60_000 });
  if (!ritmo.allowed) return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });

  const { ref } = (await req.json().catch(() => ({}))) as { ref?: unknown };
  if (typeof ref !== "string" || !/^[A-Za-z0-9_-]{4,80}$/.test(ref)) {
    return NextResponse.json({ error: "Referencia inválida" }, { status: 400 });
  }
  try {
    const consulta = await verifyTransaction(ref);
    if (!consulta.success || !consulta.data) {
      return NextResponse.json({ error: "ePayco todavía no responde por este pago. Intenta de nuevo en un minuto." }, { status: 503 });
    }
    const d = consulta.data as Record<string, unknown>;
    const resultado = await aplicarPagoDeSuscripcion(d, { soloDe: session.user.id });
    if (resultado === "sin_orden" || resultado === "ajena") {
      return NextResponse.json({ error: "No encontramos ese pago en tu cuenta." }, { status: 404 });
    }
    // Solo lo que la pantalla muestra: ePayco también devuelve datos de quien pagó.
    const pago = Object.fromEntries(
      ["x_extra2", "x_amount", "x_currency_code", "x_transaction_date", "x_bank_name", "x_franchise", "x_description", "x_response_reason_text"].map((k) => [k, d[k] ?? null]),
    );
    return NextResponse.json({ resultado, pago });
  } catch (error) {
    console.error("[epayco verificar]", error);
    return NextResponse.json({ error: "No pudimos comprobar el pago. Intenta de nuevo." }, { status: 500 });
  }
}

/** El pago de plan que esta cuenta tiene en camino, para que Suscripción lo muestre: `{ pago: null }` si no hay ninguno. */
export async function GET() {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (process.env.DEMO_MODE === "true") return NextResponse.json({ pago: null });
  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    return NextResponse.json({ pago: await pagoEnCurso(session.user.id) });
  } catch (error) {
    console.error("[epayco verificar GET]", error);
    return NextResponse.json({ error: "No pudimos consultar tus pagos." }, { status: 500 });
  }
}
