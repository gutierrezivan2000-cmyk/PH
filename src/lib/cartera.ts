// Cartera (accounts receivable) pure logic — no DB, fully unit-tested.
// Amounts are integer COP throughout.

export function fmtCOP(n: number): string {
  return `$${Math.round(n).toLocaleString("es-CO")}`;
}

// ── Plan gating ─────────────────────────────────────────────────────────────
// Cartera is a Business/Élite capability. Beta testers keep full access and
// trial users get to taste it (trials convert on the best features); a paid
// Pro plan sees the upgrade path instead.
export function canUseCartera(accessStatus: string, plan: string | null): boolean {
  if (accessStatus === "beta" || accessStatus === "trialing") return true;
  return plan === "business" || plan === "elite";
}

// ── FIFO payment allocation ────────────────────────────────────────────────

export interface AllocatableCharge {
  id: string;
  amount: number;
  paidAmount: number;
}

export interface Allocation {
  chargeId: string;
  amount: number;
}

/**
 * Apply a payment to charges oldest-first (caller passes them sorted by
 * dueDate asc). Returns per-charge allocations and any unapplied leftover
 * (saldo a favor). Skips fully-paid charges; never over-applies.
 */
export function allocateFifo(
  charges: AllocatableCharge[],
  paymentAmount: number
): { allocations: Allocation[]; leftover: number } {
  const allocations: Allocation[] = [];
  let remaining = Math.max(0, Math.round(paymentAmount));
  for (const c of charges) {
    if (remaining <= 0) break;
    const open = c.amount - c.paidAmount;
    if (open <= 0) continue;
    const apply = Math.min(open, remaining);
    allocations.push({ chargeId: c.id, amount: apply });
    remaining -= apply;
  }
  return { allocations, leftover: remaining };
}

/**
 * Serialized FIFO application inside a transaction.
 *
 * Reading the charges and computing the allocation MUST happen inside the same
 * transaction that writes them, behind a row lock on the unit — otherwise two
 * concurrent payments (double click, or a manual payment racing an ePayco
 * callback) read the same paidAmount and both impute to the oldest charge,
 * corrupting the per-charge detail that drives mora, aging and cobranza.
 *
 * `tx` is a Prisma transaction client. Returns the allocations applied.
 */
export async function applyPaymentFifoTx(
  tx: {
    $queryRaw: (q: TemplateStringsArray, ...v: unknown[]) => Promise<unknown>;
    charge: {
      findMany: (a: unknown) => Promise<AllocatableCharge[]>;
      update: (a: unknown) => Promise<unknown>;
    };
  },
  unitId: string,
  amount: number
): Promise<{ allocations: Allocation[]; leftover: number }> {
  // Lock the unit row so concurrent payments for the same unit serialize.
  await tx.$queryRaw`SELECT id FROM "Unit" WHERE id = ${unitId} FOR UPDATE`;

  const openCharges = await tx.charge.findMany({
    where: { unitId },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
    select: { id: true, amount: true, paidAmount: true },
  });

  const result = allocateFifo(openCharges, amount);
  for (const a of result.allocations) {
    await tx.charge.update({
      where: { id: a.chargeId },
      data: { paidAmount: { increment: a.amount } },
    });
  }
  return result;
}

// ── Unit summary / aging ────────────────────────────────────────────────────

export interface ChargeLike {
  amount: number;
  paidAmount: number;
  dueDate: Date | string;
}

export interface UnitSummary {
  charged: number;
  paid: number;
  /** charged - paid: positive = owes, negative = saldo a favor. */
  balance: number;
  /** Sum of unpaid amounts already past due. */
  overdueAmount: number;
  /** Days since the OLDEST overdue charge (0 when nothing is overdue). */
  overdueDays: number;
}

const FORMATO_DIA_BOGOTA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" });

/**
 * Día calendario de Bogotá, como ms a medianoche UTC (para restar días sin pelear con horas de verano ni con la zona
 * del servidor). El servidor corre en UTC: de 7 p. m. a medianoche en Colombia ya sería el día siguiente, y la mora
 * se adelantaría un día.
 */
function diaBogota(fecha: Date): number {
  const [a, m, d] = FORMATO_DIA_BOGOTA.format(fecha).split("-").map(Number);
  return Date.UTC(a, m - 1, d);
}

/** ¿Ya venció el cargo? Compara días de Bogotá: vence el día siguiente al de vencimiento, no antes. */
export function estaVencidoEl(vencimiento: Date | string, hoy: Date = new Date()): boolean {
  return diaBogota(new Date(vencimiento)) < diaBogota(hoy);
}

export function computeUnitSummary(
  charges: ChargeLike[],
  paymentsTotal: number,
  today: Date
): UnitSummary {
  const base = diaBogota(today);
  const charged = charges.reduce((s, c) => s + c.amount, 0);
  const balance = charged - paymentsTotal;

  // Lo vencido, cargo por cargo, DESPUÉS de descontar el saldo a favor que aún no está imputado (FIFO, igual que al pagar): así ni
  // el monto ni los días de mora salen de una cuota que el crédito ya cubre.
  let overdueAmount = 0;
  let oldestOverdue: number | null = null;
  for (const c of pendientesDespuesDelCredito(charges, paymentsTotal)) {
    const dueDay = diaBogota(new Date(c.dueDate));
    if (dueDay >= base) continue;
    overdueAmount += c.pendiente;
    if (oldestOverdue === null || dueDay < oldestOverdue) oldestOverdue = dueDay;
  }

  // A unit that prepaid (credit) or paid more than its per-charge allocations
  // reflect must NEVER show as overdue. Cap the overdue amount by the real
  // balance so mora, aging, intereses and cobranza never contradict the
  // account balance. (balance <= 0 → nothing overdue at all.)
  const cappedOverdue = Math.max(0, Math.min(overdueAmount, balance));

  const overdueDays =
    cappedOverdue > 0 && oldestOverdue !== null
      ? Math.round((base - oldestOverdue) / 86400000)
      : 0;

  return {
    charged,
    paid: paymentsTotal,
    balance,
    overdueAmount: cappedOverdue,
    overdueDays,
  };
}

/**
 * Lo que de verdad se debe, cargo por cargo. Un pago que no quedó imputado a ningún cargo (crédito a favor) se descuenta en
 * orden FIFO, igual que lo haría el reparto al pagar. Así el detalle de una carta suma exactamente el saldo de la unidad.
 */
export function pendientesDespuesDelCredito<T extends { amount: number; paidAmount: number; dueDate: Date | string }>(
  charges: T[],
  paymentsTotal: number
): (T & { pendiente: number })[] {
  const imputado = charges.reduce((s, c) => s + c.paidAmount, 0);
  let credito = Math.max(0, paymentsTotal - imputado);
  return [...charges]
    .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
    .map((c) => {
      const abierto = Math.max(0, c.amount - c.paidAmount);
      const usado = Math.min(abierto, credito);
      credito -= usado;
      return { ...c, pendiente: abierto - usado };
    })
    .filter((c) => c.pendiente > 0);
}

/** Standard aging bucket for reports: 0 = current, then 1-30/31-60/61-90/90+. */
export function agingBucket(overdueDays: number): "al_dia" | "d30" | "d60" | "d90" | "d90plus" {
  if (overdueDays <= 0) return "al_dia";
  if (overdueDays <= 30) return "d30";
  if (overdueDays <= 60) return "d60";
  if (overdueDays <= 90) return "d90";
  return "d90plus";
}

export const AGING_LABELS: Record<ReturnType<typeof agingBucket>, string> = {
  al_dia: "Al día",
  d30: "1-30 días",
  d60: "31-60 días",
  d90: "61-90 días",
  d90plus: "+90 días",
};

// ── Aging report + late interest ────────────────────────────────────────────

export interface AgingRow {
  bucket: ReturnType<typeof agingBucket>;
  label: string;
  count: number;
  amount: number;
}

/** Group units into aging buckets by their oldest overdue charge.
 *  Only units that actually owe overdue money are counted. */
export function computeAgingReport(
  units: { summary: Pick<UnitSummary, "overdueAmount" | "overdueDays"> }[]
): AgingRow[] {
  const order: ReturnType<typeof agingBucket>[] = ["d30", "d60", "d90", "d90plus"];
  const rows = new Map(
    order.map((b) => [b, { bucket: b, label: AGING_LABELS[b], count: 0, amount: 0 }])
  );
  for (const u of units) {
    if (u.summary.overdueAmount <= 0 || u.summary.overdueDays <= 0) continue;
    const b = agingBucket(u.summary.overdueDays);
    if (b === "al_dia") continue;
    const row = rows.get(b)!;
    row.count++;
    row.amount += u.summary.overdueAmount;
  }
  return order.map((b) => rows.get(b)!);
}

/** Monthly late interest on an overdue base at rate% (simple interest, one
 *  month). The base must EXCLUDE prior interest charges (no anatocismo). */
export function interesMora(overdueBase: number, ratePct: number): number {
  if (!Number.isFinite(overdueBase) || overdueBase <= 0) return 0;
  if (!Number.isFinite(ratePct) || ratePct <= 0) return 0;
  return Math.round(overdueBase * (ratePct / 100));
}

/**
 * Fecha de corte de los intereses de un mes: el último día de ese mes o, si el mes está en curso, hoy (días de Bogotá).
 * null si el mes todavía no empieza: no se liquida mora de un mes que no ha pasado.
 */
export function corteDeIntereses(anio: number, mes: number, hoy: Date = new Date()): Date | null {
  const diaDeHoy = diaBogota(hoy);
  if (Date.UTC(anio, mes - 1, 1) > diaDeHoy) return null;
  const corte = Math.min(Date.UTC(anio, mes, 0), diaDeHoy);
  return new Date(corte + 12 * 3600000); // mediodía UTC, como las demás fechas de la cartera: el mismo día en Bogotá
}

/**
 * Interés de mora de UNA unidad en un mes, proporcional a los días que cada cuota estuvo vencida dentro de ese mes.
 *
 * - `tasaPct` es la tasa mensual: una cuota vencida todo el mes paga la tasa completa; una que venció el día 10 paga desde el 11.
 *   Cobrarle el mes entero por un solo día de mora pasaría el tope legal (Art. 30, Ley 675).
 * - Nunca se liquida sobre intereses anteriores (no hay interés sobre interés) ni sobre lo que un saldo a favor ya cubre.
 */
export function interesDelMes(
  cargos: (ChargeLike & { type: string })[],
  pagosTotal: number,
  tasaPct: number,
  anio: number,
  mes: number,
  corte: Date
): number {
  const diaDeCorte = diaBogota(corte);
  const finDelMesAnterior = Date.UTC(anio, mes - 1, 0);
  const diasDelMes = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  let baseProporcional = 0;
  for (const c of pendientesDespuesDelCredito(cargos, pagosTotal)) {
    if (c.type === "interes") continue;
    const desde = Math.max(diaBogota(new Date(c.dueDate)), finDelMesAnterior);
    const dias = Math.round((diaDeCorte - desde) / 86400000);
    if (dias <= 0) continue;
    baseProporcional += c.pendiente * Math.min(1, dias / diasDelMes);
  }
  return interesMora(baseProporcional, tasaPct);
}

// ── Montos escritos a mano ──────────────────────────────────────────────────

/**
 * Pesos escritos o pegados por una persona: «350.000», «$ 1.250.000», «350,000», «350.000,00», «350,000.00», «350000».
 * El último separador es decimal solo si le siguen una o dos cifras; con tres, es de miles. Los centavos se redondean.
 * Devuelve null si no se entiende, para pedir el dato otra vez en lugar de guardar otro valor: «350,000» se registraba como $350.
 */
export function parseMontoCOP(raw: string): number | null {
  const t = raw.replace(/^\s*(cop)?\s*\$?/i, "").replace(/\s/g, "");
  if (/^\d+$/.test(t)) return Number(t);
  const m = /^(\d{1,3}(?:([.,])\d{3})*|\d+)(?:([.,])(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const [, entero, miles, decimal, centavos] = m;
  if (miles && decimal === miles) return null; // «1.234.56»: no se sabe qué quiso decir
  // Un solo tipo de separador de miles: «1.234,567» no es un monto.
  if (miles && entero.includes(miles === "." ? "," : ".")) return null;
  const pesos = Number(entero.replace(/[.,]/g, ""));
  if (centavos && pesos < 1000) return null; // «1.5» o «350.00»: nadie cobra $1,50; seguramente quiso decir otra cosa
  return Math.round(pesos + (centavos ? Number(`0.${centavos}`) : 0));
}

/** Porcentaje escrito a mano («1,25», «0.85», «2 %»). Aquí el punto y la coma son decimales. null si no es un número. */
export function parsePorcentaje(raw: string): number | null {
  const t = raw.replace(/[%\s]/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
}

// ── Bulk-import token parsing (units) ───────────────────────────────────────

/**
 * Interpret a non-email token from a pasted unit line as money/coefficient:
 * - "350.000" / "$350.000" / "350000" (>= 1000) → monthlyFee (COP)
 * - "1,25" / "0.85" / "2" (< 100)               → coeficiente (%)
 * Returns null when the token is plain text (label/name).
 */
export function parseNumericToken(
  raw: string
): { kind: "fee" | "coef"; value: number } | null {
  const t = raw.trim().replace(/^\$/, "").replace(/\s/g, "");
  if (!t) return null;
  // Colombian thousands format: 1.234.567 (dots) — treat as integer fee.
  if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) {
    return { kind: "fee", value: parseInt(t.replace(/\./g, ""), 10) };
  }
  // «350,000» (Excel en inglés): con coma de miles. «1,250» no: ahí la coma es el decimal de un coeficiente.
  if (/^\d{3}(,\d{3})+$|^\d{1,3}(,\d{3}){2,}$/.test(t)) {
    return { kind: "fee", value: parseInt(t.replace(/,/g, ""), 10) };
  }
  if (!/^\d+([.,]\d+)?$/.test(t)) return null;
  const value = parseFloat(t.replace(",", "."));
  if (!Number.isFinite(value)) return null;
  if (Number.isInteger(value) && value >= 1000) return { kind: "fee", value };
  if (value > 0 && value < 100) return { kind: "coef", value };
  return null;
}

/** Un celular (3XXXXXXXXX) o fijo nacional (60XXXXXXXX), con o sin +57 y con espacios o guiones. null si no lo es. */
export function parseTelefono(raw: string): string | null {
  const d = raw.trim().replace(/^\+/, "").replace(/[\s().-]/g, "");
  const m = /^(?:57)?(3\d{9}|60\d{8})$/.exec(d);
  return m ? m[1] : null;
}

// «0,0125», «1,25» o «1,234»; no «1,350000», que son dos datos (coeficiente 1 y cuota de 350.000).
const COMA_DECIMAL = /(^|,\s*)(?:(0),(?=\d{1,8}\s*(?:%|,|$))|(\d{1,2}),(?=(?:\d{1,3}|0\d{1,7})\s*(?:%|,|$)))/g;

/**
 * Parte una línea pegada («Apto 101, María, maria@x.com, 1,25, 350.000») en sus datos. La coma entre dos cifras pegadas es decimal
 * («1,25»), no un separador: al partir por ella, el coeficiente 1,25 se guardaba como 1. Con tabuladores o punto y coma (copiado de
 * Excel) un número con coma es siempre un solo dato.
 */
export function partirLineaDeUnidad(linea: string): string[] {
  const partes: string[] = [];
  for (const tramo of /[;\t]/.test(linea) ? linea.split(/[;\t]/) : [linea]) {
    if (/^\s*\$?\d+(,\d+)+\s*%?\s*$/.test(tramo) && tramo !== linea) partes.push(tramo);
    else {
      // La coma decimal se protege con una marca mientras se parte por las demás.
      const protegido = tramo.replace(COMA_DECIMAL, (_t, antes: string, cero?: string, entero?: string) => `${antes}${cero ?? entero}\u0001`);
      partes.push(...protegido.split(",").map((p) => p.replace("\u0001", ",")));
    }
  }
  return partes.map((p) => p.trim().replace(/%$/, "").trim()).filter(Boolean);
}
