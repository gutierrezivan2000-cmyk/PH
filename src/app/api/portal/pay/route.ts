export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { computeUnitSummary } from "@/lib/cartera";
import { leerPKey } from "@/lib/epayco-llaves";
import { urlBase } from "@/lib/app-url";
import { prepararVentana } from "@/lib/epayco-ventana";

const IS_DEMO = process.env.DEMO_MODE === "true";
const TOKEN_RE = /^[A-Za-z0-9_-]{16,48}$/;

/** Create a pending online-payment order for a unit and return ePayco checkout
 *  params (using the ADMIN's own merchant key, so funds settle to them). */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ error: "No disponible en demo" }, { status: 400 });

  const body = await req.json().catch(() => ({}));
  const { token, amount } = body as { token?: string; amount?: number };
  if (!token || !TOKEN_RE.test(token)) {
    return NextResponse.json({ error: "Enlace inválido." }, { status: 400 });
  }

  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { db } = await import("@/lib/db");

    const unit = await db.unit.findUnique({
      where: { portalToken: token },
      select: {
        id: true,
        label: true,
        propertyId: true,
        property: {
          select: {
            name: true,
            userId: true,
            user: { select: { epaycoPublicKey: true, epaycoPCustId: true, epaycoPKey: true, epaycoPrivateKey: true, epaycoTest: true } },
          },
        },
      },
    });
    if (!unit) return NextResponse.json({ error: "Enlace inválido." }, { status: 404 });

    // Cartera está en lanzamiento gradual: no se cobra dinero real de un módulo que no está abierto para el administrador de
    // esta copropiedad (nadie estaría del otro lado para conciliar ni responder).
    const { moduloAbiertoParaPropietario } = await import("@/lib/modulos-acceso");
    if (!(await moduloAbiertoParaPropietario("cartera", unit.property.userId))) {
      return NextResponse.json({ error: "El pago en línea no está disponible por ahora." }, { status: 503 });
    }

    // Don't take a payment the administration can no longer reconcile (their
    // plan no longer covers cartera): the money would move with no visible
    // trace on their side.
    const { ownerHasCarteraPlan } = await import("@/lib/cartera-server");
    if (!(await ownerHasCarteraPlan(unit.property.userId, "cartera"))) {
      return NextResponse.json(
        {
          error: "El pago en línea no está disponible en este momento. Comunícate con la administración.",
          code: "not_available",
        },
        { status: 403 }
      );
    }

    const merchant = unit.property.user;
    if (!merchant?.epaycoPublicKey || !merchant?.epaycoPCustId || !merchant?.epaycoPKey) {
      return NextResponse.json(
        { error: "La administración aún no ha habilitado el pago en línea.", code: "not_configured" },
        { status: 400 }
      );
    }

    // La P_KEY está cifrada en la base de datos. Si ya no se puede leer (cambió la clave de cifrado), no se abre el cobro:
    // el dinero se movería y la confirmación no se podría validar, y el pago quedaría sin acreditar. Aquí solo se comprueba
    // que se pueda leer: el checkout no necesita la llave y la llave en claro nunca sale de este servidor.
    if (leerPKey(merchant.epaycoPKey, "portal pay").estado !== "ok") {
      return NextResponse.json(
        { error: "El pago en línea no está disponible en este momento. Comunícate con la administración.", code: "not_available" },
        { status: 503 }
      );
    }

    // Current balance (charged - paid).
    const [charges, paidAgg] = await Promise.all([
      db.charge.findMany({ where: { unitId: unit.id }, select: { amount: true, paidAmount: true, dueDate: true } }),
      db.unitPayment.aggregate({ where: { unitId: unit.id }, _sum: { amount: true } }),
    ]);
    const summary = computeUnitSummary(charges, paidAgg._sum.amount || 0, new Date());
    const balance = summary.balance;

    // Amount to charge: requested (capped to balance) or the full balance.
    let amt = Math.round(Number(amount));
    if (!Number.isFinite(amt) || amt <= 0) amt = balance;
    if (balance <= 0) {
      return NextResponse.json({ error: "Tu unidad está al día — no hay saldo por pagar.", code: "no_balance" }, { status: 400 });
    }
    amt = Math.min(amt, balance);
    if (amt < 1000) {
      return NextResponse.json({ error: "El monto mínimo de pago es $1.000." }, { status: 400 });
    }

    // La dirección de retorno y de confirmación sale de la configuración (urlBase), NO de la cabecera Host de una petición
    // pública: cualquiera puede mandarla a su gusto y ePayco confirmaría el pago contra un servidor ajeno. Se resuelve ANTES de
    // gastar cupo y de crear la orden: si en producción no hay ninguna, urlBase() lanza y no se abre un cobro cuya confirmación
    // no llegaría (el dinero se movería y la orden quedaría pendiente para siempre).
    let base: string;
    try {
      base = urlBase();
    } catch (e) {
      console.error("[portal pay] no hay dirección pública configurada; no se abre el cobro:", e instanceof Error ? e.message : "error desconocido");
      return NextResponse.json(
        { error: "El pago en línea no está disponible en este momento.", code: "not_available" },
        { status: 503 }
      );
    }

    // Anti-abuse: a resident creating unlimited pending orders is the setup for
    // replay games and clutters reconciliation. 10 checkouts/hour per unit.
    // failClosed: si la base falla al contar, no se abre el cobro (sin contador no hay freno a las órdenes pendientes).
    const { rateLimit } = await import("@/lib/rate-limit");
    const rl = await rateLimit(`portal-pay:${unit.id}`, { max: 10, windowMs: 60 * 60 * 1000, failClosed: true });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Demasiados intentos de pago seguidos. Espera unos minutos e intenta de nuevo." },
        { status: 429 }
      );
    }

    const isTest = merchant.epaycoTest ?? true;
    const ref = `uadm-${unit.id.slice(-8)}-${randomBytes(4).toString("hex")}`;
    await db.unitPaymentOrder.create({
      data: {
        ref,
        userId: unit.property.userId,
        propertyId: unit.propertyId,
        unitId: unit.id,
        amount: amt,
        status: "pending",
        test: isTest,
      },
    });

    // La sesión de pago se crea aquí con las llaves de la administración: el valor va fijado y ninguna llave secreta sale del servidor.
    const privada = leerPKey(merchant.epaycoPrivateKey, "portal pay", "llave privada");
    const ventana = await prepararVentana(
      { publica: merchant.epaycoPublicKey, privada: privada.estado === "ok" ? privada.pKey : null },
      {
        factura: ref,
        nombre: `Administración ${unit.property.name}`,
        descripcion: `Pago de administración, ${unit.label}`,
        monto: amt,
        confirmacion: `${base}/api/epayco/unit-confirmation`,
        respuesta: `${base}/pago/respuesta`,
      },
      isTest,
    );
    return NextResponse.json({ ref, amount: amt, ventana });
  } catch (e) {
    console.error("[portal pay]", e);
    return NextResponse.json({ error: "No se pudo iniciar el pago. Intenta de nuevo." }, { status: 500 });
  }
}
