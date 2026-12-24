export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { fmtCOP } from "@/lib/cartera";
import { OPCIONES_TX_CARTERA } from "@/lib/cartera-movimientos";
import { MOTIVOS_DE_REVISION, MOTIVO_DESCONOCIDO, acreditarOrdenTx } from "@/lib/pagos-residentes";
import { registrarEvento } from "@/lib/agentes/eventos";

const IS_DEMO = process.env.DEMO_MODE === "true";
const DIAS_VISIBLES = 180;
const ESTADOS_POR_REVISAR = ["pending", "needs_review"];

const motivoDe = (failReason: string | null) => (failReason && MOTIVOS_DE_REVISION[failReason]) || MOTIVO_DESCONOCIDO;

/**
 * Pagos en línea de los residentes que no se pudieron acreditar solos. Sin esta lista, un pago real cuya confirmación falló (P_KEY mal
 * escrita, ePayco sin responder) quedaba marcado en la base de datos y nadie se enteraba.
 */
export async function GET(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ orders: [] });

  const r = await requireCartera("cartera");
  if ("error" in r) return r.error;
  const { userId } = r;

  const propertyId = req.nextUrl.searchParams.get("propertyId");
  if (!propertyId) return NextResponse.json({ error: "propertyId requerido" }, { status: 400 });

  try {
    const { db } = await import("@/lib/db");
    const ordenes = await db.unitPaymentOrder.findMany({
      where: {
        userId,
        propertyId,
        createdAt: { gte: new Date(Date.now() - DIAS_VISIBLES * 24 * 60 * 60 * 1000) },
        OR: [
          // Un cobro que venció sin que ePayco dijera nada es, casi siempre, alguien que abrió el pago y no lo terminó: no se lista.
          { status: "needs_review", NOT: { failReason: "expired_without_confirmation", callbackRef: null, respuestaRef: null } },
          { status: "pending", failReason: "unverified_approved" },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, unitId: true, amount: true, failReason: true, callbackRef: true, createdAt: true },
    });
    const unidades = await db.unit.findMany({
      where: { propertyId, userId, id: { in: ordenes.map((o) => o.unitId) } },
      select: { id: true, label: true },
    });
    const etiquetas = new Map(unidades.map((u) => [u.id, u.label]));
    return NextResponse.json({
      orders: ordenes.map((o) => ({
        id: o.id,
        unitLabel: etiquetas.get(o.unitId) ?? "Unidad eliminada",
        amount: o.amount,
        reference: o.callbackRef,
        createdAt: o.createdAt.toISOString(),
        reason: motivoDe(o.failReason).texto,
        canCredit: motivoDe(o.failReason).acreditable && etiquetas.has(o.unitId),
      })),
    });
  } catch (error) {
    console.error("[cartera pagos-en-linea GET]", error);
    return NextResponse.json({ error: "Error al cargar los pagos en línea" }, { status: 500 });
  }
}

/**
 * El administrador resuelve un pago por revisar: lo acredita (ya comprobó en SU panel de ePayco que el dinero entró) o lo descarta.
 * Descartar no es definitivo: si después ePayco lo confirma como aprobado, se acredita.
 */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true });

  const r = await requireCartera("cartera");
  if ("error" in r) return r.error;
  const { userId } = r;

  const { id, action } = (await req.json().catch(() => ({}))) as { id?: string; action?: string };
  if (!id || typeof id !== "string" || (action !== "credit" && action !== "dismiss")) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  try {
    const { db } = await import("@/lib/db");
    const orden = await db.unitPaymentOrder.findFirst({ where: { id, userId, status: { in: ESTADOS_POR_REVISAR } } });
    if (!orden) return NextResponse.json({ error: "Ese pago ya se resolvió o no existe. Actualiza la página." }, { status: 404 });
    const unidad = await db.unit.findFirst({ where: { id: orden.unitId, propertyId: orden.propertyId, userId }, select: { label: true } });

    if (action === "dismiss") {
      const { count } = await db.unitPaymentOrder.updateMany({
        where: { id, userId, status: { in: ESTADOS_POR_REVISAR } },
        data: { status: "rejected", failReason: "dismissed_by_admin" },
      });
      if (count === 0) return NextResponse.json({ error: "Ese pago ya se resolvió. Actualiza la página." }, { status: 409 });
      await registrarEvento({
        userId,
        propertyId: orden.propertyId,
        modulo: "cartera",
        accion: "pago_en_linea_descartado",
        resumen: `Pago en línea por revisar de ${fmtCOP(orden.amount)} de ${unidad?.label ?? "una unidad"} descartado${orden.callbackRef ? ` (ref. ${orden.callbackRef})` : ""}`,
        refType: "UnitPaymentOrder",
        refId: orden.id,
      });
      return NextResponse.json({ ok: true });
    }

    if (!unidad || !motivoDe(orden.failReason).acreditable) {
      return NextResponse.json({ error: "Este pago no se puede acreditar desde aquí. Regístralo con «Registrar pago» y descarta este aviso." }, { status: 400 });
    }
    // La referencia solo se reclama como única si la trajo un aviso con firma válida; la de un aviso sin firma podría ser inventada y
    // bloquearía el pago que de verdad la tiene.
    const refFirmada = orden.failReason === "unverified_approved" || orden.failReason === "real_payment_on_test_order" ? orden.callbackRef : null;
    const acreditado = await db.$transaction(
      (tx) => acreditarOrdenTx(tx, orden, { epaycoRef: refFirmada, referencia: orden.callbackRef, nota: "Pago en línea acreditado por el administrador", desde: ESTADOS_POR_REVISAR }),
      OPCIONES_TX_CARTERA
    );
    if (!acreditado) return NextResponse.json({ error: "Ese pago ya se resolvió. Actualiza la página." }, { status: 409 });
    await registrarEvento({
      userId,
      propertyId: orden.propertyId,
      modulo: "cartera",
      accion: "pago_en_linea_acreditado_a_mano",
      resumen: `Pago en línea de ${fmtCOP(orden.amount)} acreditado a mano en ${unidad.label}${orden.callbackRef ? ` (ref. ${orden.callbackRef})` : ""}`,
      refType: "UnitPaymentOrder",
      refId: orden.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if ((error as { code?: string })?.code === "P2002") {
      return NextResponse.json({ error: "Esa referencia de ePayco ya se acreditó en otro pago." }, { status: 409 });
    }
    console.error("[cartera pagos-en-linea POST]", error);
    return NextResponse.json({ error: "Error al resolver el pago" }, { status: 500 });
  }
}
