export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { fmtCOP } from "@/lib/cartera";
import { OPCIONES_TX_CARTERA, anularCobrosTx, aplicarCreditosTx, bloquearUnidadTx } from "@/lib/cartera-movimientos";
import { registrarEvento } from "@/lib/agentes/eventos";

const IS_DEMO = process.env.DEMO_MODE === "true";

const TYPES = ["extraordinaria", "otro", "interes"] as const;

/** Create an individual (non-monthly) charge for a unit. */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true }, { status: 201 });

  const r = await requireCartera("cartera");
  if ("error" in r) return r.error;
  const { userId } = r;

  const body = await req.json().catch(() => ({}));
  const { propertyId, unitId, concept, amount, dueDate, type } = body as {
    propertyId?: string;
    unitId?: string;
    concept?: string;
    amount?: number;
    dueDate?: string;
    type?: string;
  };

  const amt = Math.round(Number(amount));
  if (
    !propertyId ||
    !unitId ||
    !concept?.trim() ||
    !Number.isFinite(amt) ||
    amt <= 0 ||
    amt > 1_000_000_000
  ) {
    return NextResponse.json({ error: "Concepto y monto son requeridos." }, { status: 400 });
  }
  if (!TYPES.includes((type || "otro") as (typeof TYPES)[number])) {
    return NextResponse.json({ error: "Tipo de cobro inválido." }, { status: 400 });
  }
  const due = dueDate ? new Date(`${dueDate}T12:00:00`) : new Date();
  if (Number.isNaN(due.getTime())) {
    return NextResponse.json({ error: "Fecha límite inválida." }, { status: 400 });
  }

  try {
    const { db } = await import("@/lib/db");
    const unit = await db.unit.findFirst({
      where: { id: unitId, propertyId, userId },
      select: { id: true, label: true },
    });
    if (!unit) {
      return NextResponse.json({ error: "Unidad no encontrada" }, { status: 404 });
    }

    const charge = await db.$transaction(async (tx) => {
      await bloquearUnidadTx(tx, unitId);
      const creado = await tx.charge.create({
        data: {
          userId,
          propertyId,
          unitId,
          concept: concept.trim().slice(0, 200),
          type: (type || "otro") as string,
          amount: amt,
          dueDate: due,
        },
      });
      // Si la unidad tiene saldo a favor, cubre el cobro nuevo de una vez.
      await aplicarCreditosTx(tx, { unitId });
      return creado;
    }, OPCIONES_TX_CARTERA);

    await registrarEvento({
      userId,
      propertyId,
      modulo: "cartera",
      accion: "cobro_creado",
      resumen: `Cobro de ${fmtCOP(amt)} creado en ${unit.label ?? "una unidad"}: ${charge.concept}`,
      refType: "Charge",
      refId: charge.id,
    });

    return NextResponse.json({ ok: true, id: charge.id }, { status: 201 });
  } catch (error) {
    console.error("[cartera charges POST]", error);
    return NextResponse.json({ error: "Error al crear el cobro" }, { status: 500 });
  }
}

/** Anula un cobro. Si ya tenía abonos, los pagos se conservan: lo abonado vuelve a ser saldo a favor de la unidad. */
export async function DELETE(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true });

  const r = await requireCartera("cartera");
  if ("error" in r) return r.error;
  const { userId } = r;

  const id = req.nextUrl.searchParams.get("id");
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });

  try {
    const { db } = await import("@/lib/db");
    const charge = await db.charge.findFirst({
      where: { id, userId },
      select: { id: true, unitId: true, propertyId: true, concept: true, amount: true, unit: { select: { label: true } } },
    });
    if (!charge) {
      return NextResponse.json({ error: "Cobro no encontrado" }, { status: 404 });
    }
    const anulado = await db.$transaction(async (tx) => {
      await bloquearUnidadTx(tx, charge.unitId);
      return anularCobrosTx(tx, { id }, { unitId: charge.unitId });
    }, OPCIONES_TX_CARTERA);
    if (anulado.cantidad === 0) {
      return NextResponse.json({ error: "Cobro no encontrado" }, { status: 404 });
    }
    await registrarEvento({
      userId,
      propertyId: charge.propertyId,
      modulo: "cartera",
      accion: "cobro_eliminado",
      resumen: `Cobro de ${fmtCOP(charge.amount)} eliminado en ${charge.unit?.label ?? "una unidad"}: ${charge.concept}${anulado.liberado > 0 ? ` (${fmtCOP(anulado.liberado)} ya abonados volvieron a la cuenta de la unidad)` : ""}`,
      refType: "Charge",
      refId: charge.id,
    });
    return NextResponse.json({ ok: true, released: anulado.liberado });
  } catch (error) {
    console.error("[cartera charges DELETE]", error);
    return NextResponse.json({ error: "Error al eliminar el cobro" }, { status: 500 });
  }
}
