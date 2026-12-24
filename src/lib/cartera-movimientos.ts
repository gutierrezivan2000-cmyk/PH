/**
 * Movimientos de la cartera que tocan varias filas a la vez: aplicar saldos a favor, anular un pago y anular cobros.
 * Todos corren DENTRO de una transacción y con la(s) unidad(es) bloqueada(s), igual que applyPaymentFifoTx: dos operaciones sobre la
 * misma unidad se hacen una después de la otra y nunca imputan dos veces el mismo peso.
 *
 * Lo que siempre se cumple al terminar:
 *   - lo pagado de cada cobro (Charge.paidAmount) = la suma de lo que los pagos le aplicaron (UnitPayment.allocations);
 *   - la plata de un pago nunca se pierde: lo que no cubre un cobro queda como saldo a favor;
 *   - si hay saldo a favor, no hay cobros abiertos que ese saldo pudiera cubrir.
 */
import type { Prisma } from "@/generated/prisma/client";
import { allocateFifo, type Allocation } from "@/lib/cartera";

export type TxCartera = Prisma.TransactionClient;

/** Una propiedad grande mueve cientos de filas: los 5 s que Prisma da por defecto no alcanzan y revertirían la causación entera. */
export const OPCIONES_TX_CARTERA = { maxWait: 10_000, timeout: 45_000 } as const;

export async function bloquearUnidadTx(tx: TxCartera, unitId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Unit" WHERE id = ${unitId} FOR UPDATE`;
}

/** Bloquea la propiedad y todas sus unidades, siempre en el mismo orden para que dos corridas no se bloqueen entre sí. */
export async function bloquearUnidadesDeLaPropiedadTx(tx: TxCartera, propertyId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Property" WHERE id = ${propertyId} FOR UPDATE`;
  await tx.$queryRaw`SELECT id FROM "Unit" WHERE "propertyId" = ${propertyId} ORDER BY id FOR UPDATE`;
}

/** Las aplicaciones guardadas en un pago, sin confiar en la forma del JSON. */
export function aplicacionesDe(valor: unknown): Allocation[] {
  if (!Array.isArray(valor)) return [];
  return (valor as unknown[]).flatMap((a) => {
    const { chargeId, amount } = (a ?? {}) as { chargeId?: unknown; amount?: unknown };
    return typeof chargeId === "string" && typeof amount === "number" && amount > 0 ? [{ chargeId, amount: Math.round(amount) }] : [];
  });
}

/**
 * Aplica los saldos a favor a los cobros abiertos, del más antiguo al más reciente, y deja escrito en cada pago a qué se aplicó
 * (para poder reversarlo exacto). Devuelve cuánto se aplicó. La unidad o la propiedad ya debe estar bloqueada.
 */
export async function aplicarCreditosTx(tx: TxCartera, donde: { unitId: string } | { propertyId: string }): Promise<number> {
  const [pagado, imputado] = await Promise.all([
    tx.unitPayment.groupBy({ by: ["unitId"], where: donde, _sum: { amount: true } }),
    tx.charge.groupBy({ by: ["unitId"], where: donde, _sum: { amount: true, paidAmount: true } }),
  ]);
  const cobros = new Map(imputado.map((c) => [c.unitId, { total: c._sum.amount ?? 0, pagado: c._sum.paidAmount ?? 0 }]));
  // Solo interesan las unidades con plata sin aplicar Y con algún cobro abierto.
  const unidades = pagado
    .filter((p) => {
      const c = cobros.get(p.unitId);
      return c && (p._sum.amount ?? 0) > c.pagado && c.total > c.pagado;
    })
    .map((p) => p.unitId);
  if (unidades.length === 0) return 0;

  const [cargos, pagos] = await Promise.all([
    tx.charge.findMany({
      where: { unitId: { in: unidades } },
      orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
      select: { id: true, unitId: true, amount: true, paidAmount: true },
    }),
    tx.unitPayment.findMany({
      where: { unitId: { in: unidades } },
      orderBy: [{ receivedAt: "asc" }, { createdAt: "asc" }],
      select: { id: true, unitId: true, amount: true, allocations: true },
    }),
  ]);

  const abonado = new Map<string, number>();
  for (const pago of pagos) {
    const previas = aplicacionesDe(pago.allocations);
    const libre = pago.amount - previas.reduce((s, a) => s + a.amount, 0);
    if (libre <= 0) continue;
    const { allocations } = allocateFifo(cargos.filter((c) => c.unitId === pago.unitId), libre);
    if (allocations.length === 0) continue;
    for (const a of allocations) {
      cargos.find((c) => c.id === a.chargeId)!.paidAmount += a.amount;
      abonado.set(a.chargeId, (abonado.get(a.chargeId) ?? 0) + a.amount);
    }
    await tx.unitPayment.update({ where: { id: pago.id }, data: { allocations: [...previas, ...allocations] as unknown as object } });
  }
  let total = 0;
  for (const [id, monto] of abonado) {
    await tx.charge.update({ where: { id }, data: { paidAmount: { increment: monto } } });
    total += monto;
  }
  return total;
}

/**
 * Borra un pago y devuelve a cada cobro exactamente lo que ese pago le había abonado. Si la unidad tenía otros pagos con saldo a
 * favor, ese saldo cubre lo que quedó abierto. La unidad ya debe estar bloqueada.
 */
export async function anularPagoTx(tx: TxCartera, pago: { id: string; unitId: string; allocations: unknown }): Promise<void> {
  for (const a of aplicacionesDe(pago.allocations)) {
    await tx.charge.updateMany({ where: { id: a.chargeId, unitId: pago.unitId }, data: { paidAmount: { decrement: a.amount } } });
  }
  await tx.unitPayment.delete({ where: { id: pago.id } });
  await aplicarCreditosTx(tx, { unitId: pago.unitId });
}

/**
 * Borra cobros mal hechos sin tocar los pagos: lo que ya se les había abonado vuelve a ser saldo a favor de la unidad y se aplica a
 * sus otros cobros abiertos. Antes había que borrar primero los pagos (también los reales) para poder corregir una cuota.
 * Las unidades ya deben estar bloqueadas. Devuelve lo que se borró.
 */
export async function anularCobrosTx(
  tx: TxCartera,
  donde: Prisma.ChargeWhereInput,
  alcance: { unitId: string } | { propertyId: string }
): Promise<{ cantidad: number; total: number; liberado: number }> {
  const cobros = await tx.charge.findMany({ where: { ...donde, ...alcance }, select: { id: true, unitId: true, amount: true, paidAmount: true } });
  if (cobros.length === 0) return { cantidad: 0, total: 0, liberado: 0 };

  const borrados = new Set(cobros.map((c) => c.id));
  const conAbonos = [...new Set(cobros.filter((c) => c.paidAmount > 0).map((c) => c.unitId))];
  if (conAbonos.length > 0) {
    const pagos = await tx.unitPayment.findMany({ where: { unitId: { in: conAbonos } }, select: { id: true, allocations: true } });
    for (const p of pagos) {
      const previas = aplicacionesDe(p.allocations);
      const quedan = previas.filter((a) => !borrados.has(a.chargeId));
      if (quedan.length === previas.length) continue;
      await tx.unitPayment.update({ where: { id: p.id }, data: { allocations: quedan as unknown as object } });
    }
  }
  await tx.charge.deleteMany({ where: { id: { in: [...borrados] } } });
  if (conAbonos.length > 0) await aplicarCreditosTx(tx, alcance);
  return {
    cantidad: cobros.length,
    total: cobros.reduce((s, c) => s + c.amount, 0),
    liberado: cobros.reduce((s, c) => s + c.paidAmount, 0),
  };
}
