import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { PLANS } from "@/lib/epayco";
import { normalizePlanId, hasActiveAccess, type CanonicalPlan, RENOVAR_DESDE_DIAS, puedeRenovar } from "@/lib/plan";
import { urlBase } from "@/lib/app-url";
import { prepararVentana } from "@/lib/epayco-ventana";

const IS_DEMO = process.env.DEMO_MODE === "true";

const ERROR_SIN_LLAVES = "El pago en línea aún no está disponible. Escríbenos a soporte@sophiagrouph.com.";
/**
 * Sin la pública no abre el pago; sin las otras dos ePayco cobra pero el pago no se puede comprobar ni activar el plan. La privada
 * (EPAYCO_PRIVATE_KEY) abre la ventana nueva: si falta, se usa la anterior (ver lib/epayco-ventana.ts).
 */
const LLAVES_PARA_COBRAR = ["EPAYCO_PUBLIC_KEY", "EPAYCO_P_CUST_ID", "EPAYCO_P_KEY"];

const ERROR_SIN_DIRECCION = "El pago en línea no está disponible en este momento. Intenta de nuevo más tarde.";

/**
 * Dirección pública para los retornos y la confirmación del pago, o null si en producción no hay ninguna configurada. Se evalúa
 * en cada petición (nunca al cargar el módulo). Sin dirección NO se abre el cobro: con la confirmación apuntando a localhost,
 * ePayco cobraría y el pago nunca se acreditaría.
 */
function direccionPublica(): string | null {
  try {
    return urlBase();
  } catch (e) {
    console.error("[CHECKOUT] no hay dirección pública configurada; no se abre el pago:", e);
    return null;
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  // In demo mode: simulate a successful subscription
  if (IS_DEMO) {
    const appUrl = direccionPublica();
    if (!appUrl) return NextResponse.json({ error: ERROR_SIN_DIRECCION }, { status: 500 });
    return NextResponse.json({ url: `${appUrl}/dashboard?success=true&demo=1` });
  }

  let planType: CanonicalPlan = "pro";
  try {
    const body = await req.json();
    if (body.plan === "elite" || body.plan === "business" || body.plan === "pro") {
      planType = body.plan;
    }
  } catch {
    // default to pro
  }

  // El mismo plan solo se vuelve a vender cuando está por terminar (o ya terminó): evita la compra doble por un segundo clic. El mes
  // renovado se suma al que está corriendo (ver lib/pagos-suscripcion.ts). Cambiar de plan se puede siempre.
  try {
    const { db } = await import("@/lib/db");
    const existing = await db.subscription.findUnique({
      where: { userId: session.user.id },
    });
    const access = hasActiveAccess(existing);
    if (access.status === "active" && normalizePlanId(existing?.planId) === planType && !puedeRenovar(access.periodEndsAt)) {
      const hasta = access.periodEndsAt
        ? ` hasta el ${access.periodEndsAt.toLocaleDateString("es-CO", { day: "numeric", month: "long", timeZone: "America/Bogota" })}. Podrás renovarlo ${RENOVAR_DESDE_DIAS} días antes`
        : "";
      return NextResponse.json({ error: `Ya tienes este plan activo${hasta}.` }, { status: 400 });
    }
  } catch (e) {
    console.error("[CHECKOUT] DB check failed, proceeding:", e);
  }

  const faltan = LLAVES_PARA_COBRAR.filter((v) => !process.env[v]?.trim());
  if (faltan.length > 0) {
    console.error("[CHECKOUT] ePayco sin configurar; no se abre el pago. Faltan:", faltan.join(", "));
    return NextResponse.json({ error: ERROR_SIN_LLAVES }, { status: 503 });
  }

  const appUrl = direccionPublica();
  if (!appUrl) return NextResponse.json({ error: ERROR_SIN_DIRECCION }, { status: 500 });
  const plan = PLANS[planType];
  const invoice = `ph-${session.user.id}-${Date.now()}`;

  // Persist a server-side pending order. The confirmation callback resolves
  // userId + plan + expected amount from this record (keyed by `invoice`),
  // never from the tamperable x_extra fields.
  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { db } = await import("@/lib/db");
    await db.pendingOrder.create({
      data: {
        ref: invoice,
        userId: session.user.id,
        planType,
        amount: plan.amount,
        currency: plan.currency,
        status: "pending",
      },
    });
  } catch (e) {
    // Sin pedido pendiente la confirmación no puede acreditar nada (ya no hay
    // respaldo por monto firmado): NO se abre el cobro, para no cobrar sin suscripción.
    console.error("[CHECKOUT] pending order create failed; no se abre el pago:", e);
    return NextResponse.json({ error: "No pudimos iniciar el pago. Intenta de nuevo." }, { status: 503 });
  }

  const ventana = await prepararVentana(
    { publica: process.env.EPAYCO_PUBLIC_KEY!.trim(), privada: process.env.EPAYCO_PRIVATE_KEY?.trim() || null },
    {
      factura: invoice,
      nombre: plan.name,
      descripcion: plan.description,
      monto: plan.amount,
      confirmacion: `${appUrl}/api/epayco/confirmation`,
      respuesta: `${appUrl}/dashboard/epayco/response`,
      extras: { extra1: session.user.id, extra2: plan.idPlan },
      comprador: { nombre: session.user.name, correo: session.user.email },
    },
    process.env.EPAYCO_TEST === "true",
  );
  return NextResponse.json({ ventana });
}
