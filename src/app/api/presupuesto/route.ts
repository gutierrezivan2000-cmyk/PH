export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { registrarEvento } from "@/lib/agentes/eventos";
import {
  computeBudgetExecution,
  saldoDelFondo,
  sanitizeBudgetItems,
  MAX_RUBROS,
  type BudgetItem,
  type LedgerLike,
} from "@/lib/presupuesto";
import { limitesDelAnio, recaudoPorMes } from "@/lib/recaudo";

const IS_DEMO = process.env.DEMO_MODE === "true";

export async function GET(req: NextRequest) {
  if (IS_DEMO) {
    const { getDemoBudget } = await import("@/lib/demo-store");
    const pid = req.nextUrl.searchParams.get("propertyId") || "prop-demo-001";
    const year = parseInt(req.nextUrl.searchParams.get("year") || "", 10) || new Date().getFullYear();
    const { items, entries } = getDemoBudget(pid, year);
    return NextResponse.json({
      items,
      entries,
      execution: computeBudgetExecution(items, entries as unknown as LedgerLike[]),
    });
  }

  const r = await requireCartera("presupuesto");
  if ("error" in r) return r.error;
  const { userId } = r;

  const propertyId = req.nextUrl.searchParams.get("propertyId");
  const year = parseInt(req.nextUrl.searchParams.get("year") || "", 10);
  if (!propertyId || !Number.isInteger(year) || year < 2020 || year > 2100) {
    return NextResponse.json({ error: "propertyId y year requeridos" }, { status: 400 });
  }

  try {
    const { db } = await import("@/lib/db");
    const property = await db.property.findFirst({
      where: { id: propertyId, userId },
      select: { id: true },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const yearStart = new Date(year, 0, 1);
    const yearEnd = new Date(year + 1, 0, 1);

    const [budget, entries, fondoPrevio, pagosDeCartera] = await Promise.all([
      db.budget.findUnique({ where: { propertyId_year: { propertyId, year } } }),
      db.ledgerEntry.findMany({
        where: { propertyId, date: { gte: yearStart, lt: yearEnd } },
        orderBy: { date: "desc" },
      }),
      db.ledgerEntry.groupBy({
        by: ["type"],
        where: { propertyId, type: { in: ["fondo_aporte", "fondo_retiro"] }, date: { lt: yearStart } },
        _sum: { amount: true },
      }),
      db.unitPayment.findMany({ where: { propertyId, receivedAt: limitesDelAnio(year) }, select: { amount: true, receivedAt: true } }),
    ]);

    const items = (budget?.items as BudgetItem[] | undefined) ?? [];
    const execution = computeBudgetExecution(items, entries as unknown as LedgerLike[], saldoDelFondo(fondoPrevio));

    // Lo que entró en Cartera cada mes y si ya se registró aquí: los dos módulos no comparten movimientos.
    const recaudo = recaudoPorMes(year, pagosDeCartera, entries);
    return NextResponse.json({ items, entries, execution, recaudo });
  } catch (error) {
    console.error("[presupuesto GET]", error);
    return NextResponse.json({ error: "Error al cargar el presupuesto" }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true });

  const r = await requireCartera("presupuesto");
  if ("error" in r) return r.error;
  const { userId } = r;

  const body = await req.json().catch(() => ({}));
  const { propertyId, year, items } = body as {
    propertyId?: string;
    year?: number;
    items?: unknown;
  };
  const y = Number(year);
  if (!propertyId || !Number.isInteger(y) || y < 2020 || y > 2100) {
    return NextResponse.json({ error: "propertyId y year requeridos" }, { status: 400 });
  }
  // Guardar reemplaza la lista completa: una petición sin rubros (cortada o mal armada) no puede borrar el presupuesto del año.
  if (!Array.isArray(items)) {
    return NextResponse.json({ error: "Faltan los rubros del presupuesto." }, { status: 400 });
  }
  if (items.length > MAX_RUBROS) {
    return NextResponse.json({ error: `Un presupuesto puede tener máximo ${MAX_RUBROS} rubros.` }, { status: 400 });
  }

  try {
    const { db } = await import("@/lib/db");
    const property = await db.property.findFirst({
      where: { id: propertyId, userId },
      select: { id: true },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const clean = sanitizeBudgetItems(items);
    const budget = await db.budget.upsert({
      where: { propertyId_year: { propertyId, year: y } },
      create: { userId, propertyId, year: y, items: clean as unknown as object },
      update: { items: clean as unknown as object },
    });

    await registrarEvento({
      userId,
      propertyId,
      modulo: "presupuesto",
      accion: "presupuesto_guardado",
      resumen: `Presupuesto ${y} guardado con ${clean.length} rubros`,
      refType: "Budget",
      refId: budget.id,
    });

    return NextResponse.json({ ok: true, items: budget.items });
  } catch (error) {
    console.error("[presupuesto PUT]", error);
    return NextResponse.json({ error: "Error al guardar el presupuesto" }, { status: 500 });
  }
}
