export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { corteDeIntereses, fmtCOP, interesDelMes } from "@/lib/cartera";
import { OPCIONES_TX_CARTERA, aplicarCreditosTx, bloquearUnidadesDeLaPropiedadTx } from "@/lib/cartera-movimientos";
import { registrarEvento } from "@/lib/agentes/eventos";

const IS_DEMO = process.env.DEMO_MODE === "true";

// Ni en los picos de usura (2023: cerca de 3,3 % mensual) el tope legal ha pasado de aquí: por encima es un error de digitación.
const TASA_MENSUAL_MAXIMA = 5;

const MONTH_NAMES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/**
 * Monthly late-interest liquidation for a property. For every unit with an
 * overdue balance (EXCLUDING prior interest charges — no interest on
 * interest), creates one "interes" charge for the given month at rate%,
 * pro-rated by the days each charge was overdue within that month.
 * Idempotent per (unit, month, year). Also persists the rate to the
 * property's building profile for next time.
 */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true, created: 0 });

  const r = await requireCartera("cartera");
  if ("error" in r) return r.error;
  const { userId } = r;

  const body = await req.json().catch(() => ({}));
  const { propertyId, month, year, rate } = body as {
    propertyId?: string;
    month?: number;
    year?: number;
    rate?: number;
  };

  const m = Number(month);
  const y = Number(year);
  const pct = Number(rate);
  if (!propertyId || !Number.isInteger(m) || m < 1 || m > 12 || !Number.isInteger(y) || y < 2020 || y > 2100) {
    return NextResponse.json({ error: "Mes y año inválidos." }, { status: 400 });
  }
  if (!Number.isFinite(pct) || pct <= 0 || pct > TASA_MENSUAL_MAXIMA) {
    return NextResponse.json(
      { error: `Tasa mensual inválida: debe ser mayor que 0 y de máximo ${TASA_MENSUAL_MAXIMA} %. Recuerda el tope legal: 1,5 veces el interés bancario corriente.` },
      { status: 400 }
    );
  }
  // Corte = último día del mes (o hoy, si es el mes en curso): con el saldo de hoy en un mes pasado se cobraría de más.
  const corte = corteDeIntereses(y, m);
  if (!corte) {
    return NextResponse.json(
      { error: "No puedes liquidar intereses de un mes que aún no ha empezado." },
      { status: 400 }
    );
  }

  try {
    const { db } = await import("@/lib/db");
    const { parseFeatures } = await import("@/lib/compliance");

    const property = await db.property.findFirst({
      where: { id: propertyId, userId },
      select: { id: true, features: true },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    // Serializa las liquidaciones del mismo (propiedad, mes, año): sin el candado,
    // dos peticiones simultáneas (doble clic, reintento) leen `existing` vacío y
    // ambas insertan, duplicando el interés de mora (tope legal Art. 30 Ley 675).
    const { toCreate, alreadyLiquidated } = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${propertyId}:interes:${y}:${m}`}))`;
      await bloquearUnidadesDeLaPropiedadTx(tx, propertyId);
      // Primero los saldos a favor: lo que ya está pagado no genera mora.
      await aplicarCreditosTx(tx, { propertyId });

      const [units, charges, existing, paymentSums] = await Promise.all([
        tx.unit.findMany({ where: { propertyId }, select: { id: true } }),
        tx.charge.findMany({
          where: { propertyId },
          select: { unitId: true, type: true, amount: true, paidAmount: true, dueDate: true },
        }),
        tx.charge.findMany({
          where: { propertyId, type: "interes", month: m, year: y },
          select: { unitId: true },
        }),
        tx.unitPayment.groupBy({
          by: ["unitId"],
          where: { propertyId },
          _sum: { amount: true },
        }),
      ]);
      const paidByUnit = new Map(paymentSums.map((p) => [p.unitId, p._sum.amount || 0]));
      const alreadyLiquidated = new Set(existing.map((c) => c.unitId));

      const chargesByUnit = new Map<string, typeof charges>();
      for (const c of charges) {
        const list = chargesByUnit.get(c.unitId) || [];
        list.push(c);
        chargesByUnit.set(c.unitId, list);
      }

      const concept = `Intereses de mora ${MONTH_NAMES[m - 1]} ${y} (${pct}% mensual)`;
      const toCreate: {
        userId: string;
        propertyId: string;
        unitId: string;
        concept: string;
        type: string;
        amount: number;
        month: number;
        year: number;
        dueDate: Date;
      }[] = [];

      for (const u of units) {
        if (alreadyLiquidated.has(u.id)) continue;
        const interest = interesDelMes(chargesByUnit.get(u.id) || [], paidByUnit.get(u.id) || 0, pct, y, m, corte);
        if (interest < 100) continue; // ignore negligible amounts (< COP $100)
        toCreate.push({
          userId,
          propertyId,
          unitId: u.id,
          concept,
          type: "interes",
          amount: interest,
          month: m,
          year: y,
          dueDate: corte,
        });
      }

      if (toCreate.length > 0) {
        await tx.charge.createMany({ data: toCreate });
      }
      return { toCreate, alreadyLiquidated };
    }, OPCIONES_TX_CARTERA);

    if (toCreate.length > 0) {
      await registrarEvento({
        userId,
        propertyId,
        modulo: "cartera",
        accion: "intereses_causados",
        resumen: `Intereses de mora de ${MONTH_NAMES[m - 1]} ${y} (${pct}% mensual) causados en ${toCreate.length} unidades (total ${fmtCOP(toCreate.reduce((s, c) => s + c.amount, 0))})`,
      });
    }

    // Remember the rate in the building profile (best effort).
    try {
      const features = parseFeatures(property.features);
      await db.property.update({
        where: { id: propertyId },
        data: { features: { ...features, tasaMora: pct } as object },
      });
    } catch {
      // non-fatal
    }

    return NextResponse.json({
      ok: true,
      created: toCreate.length,
      skippedExisting: alreadyLiquidated.size,
      total: toCreate.reduce((s, c) => s + c.amount, 0),
      cutoff: corte.toISOString(),
    });
  } catch (error) {
    console.error("[cartera intereses]", error);
    return NextResponse.json({ error: "Error al liquidar intereses" }, { status: 500 });
  }
}
