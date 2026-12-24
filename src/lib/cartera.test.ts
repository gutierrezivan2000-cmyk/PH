import { describe, expect, it } from "vitest";
import {
  fmtCOP,
  canUseCartera,
  allocateFifo,
  computeUnitSummary,
  estaVencidoEl,
  pendientesDespuesDelCredito,
  agingBucket,
  parseNumericToken,
  computeAgingReport,
  interesMora,
  corteDeIntereses,
  interesDelMes,
  parseMontoCOP,
  parsePorcentaje,
  parseTelefono,
  partirLineaDeUnidad,
} from "./cartera";

describe("fmtCOP", () => {
  it("formats with es-CO thousands separators", () => {
    expect(fmtCOP(350000)).toBe("$350.000");
    expect(fmtCOP(0)).toBe("$0");
    expect(fmtCOP(1234567.6)).toBe("$1.234.568");
  });
});

describe("canUseCartera (plan gate)", () => {
  it("beta and trialing always pass", () => {
    expect(canUseCartera("beta", null)).toBe(true);
    expect(canUseCartera("trialing", "pro")).toBe(true);
  });
  it("paid plans: business/elite yes, pro no", () => {
    expect(canUseCartera("active", "business")).toBe(true);
    expect(canUseCartera("active", "elite")).toBe(true);
    expect(canUseCartera("active", "pro")).toBe(false);
    expect(canUseCartera("active", null)).toBe(false);
  });
  it("grace period follows the plan", () => {
    expect(canUseCartera("grace", "business")).toBe(true);
    expect(canUseCartera("grace", "pro")).toBe(false);
  });
});

describe("allocateFifo", () => {
  const charges = [
    { id: "a", amount: 100, paidAmount: 0 },
    { id: "b", amount: 200, paidAmount: 50 },
    { id: "c", amount: 300, paidAmount: 300 }, // fully paid — must be skipped
    { id: "d", amount: 400, paidAmount: 0 },
  ];

  it("applies oldest-first and stops when exhausted", () => {
    const { allocations, leftover } = allocateFifo(charges, 180);
    expect(allocations).toEqual([
      { chargeId: "a", amount: 100 },
      { chargeId: "b", amount: 80 },
    ]);
    expect(leftover).toBe(0);
  });

  it("skips fully-paid charges and spills into later ones", () => {
    const { allocations } = allocateFifo(charges, 300);
    expect(allocations).toEqual([
      { chargeId: "a", amount: 100 },
      { chargeId: "b", amount: 150 },
      { chargeId: "d", amount: 50 },
    ]);
  });

  it("returns leftover as credit when payment exceeds all open charges", () => {
    const { allocations, leftover } = allocateFifo(charges, 1000);
    expect(allocations).toEqual([
      { chargeId: "a", amount: 100 },
      { chargeId: "b", amount: 150 },
      { chargeId: "d", amount: 400 },
    ]);
    expect(leftover).toBe(350);
  });

  it("handles zero/negative payments and empty charge lists", () => {
    expect(allocateFifo(charges, 0)).toEqual({ allocations: [], leftover: 0 });
    expect(allocateFifo(charges, -50)).toEqual({ allocations: [], leftover: 0 });
    expect(allocateFifo([], 500)).toEqual({ allocations: [], leftover: 500 });
  });

  it("never over-applies on exact amounts", () => {
    const { allocations, leftover } = allocateFifo(
      [{ id: "x", amount: 100, paidAmount: 0 }],
      100
    );
    expect(allocations).toEqual([{ chargeId: "x", amount: 100 }]);
    expect(leftover).toBe(0);
  });
});

describe("computeUnitSummary", () => {
  const today = new Date(2026, 6, 20); // Jul 20 2026

  it("computes balance from totals (credit shows as negative)", () => {
    const s = computeUnitSummary(
      [{ amount: 300, paidAmount: 300, dueDate: new Date(2026, 5, 10) }],
      400,
      today
    );
    expect(s.charged).toBe(300);
    expect(s.paid).toBe(400);
    expect(s.balance).toBe(-100);
    expect(s.overdueAmount).toBe(0);
  });

  it("tracks overdue amount and days from the oldest overdue charge", () => {
    const s = computeUnitSummary(
      [
        { amount: 100, paidAmount: 0, dueDate: new Date(2026, 4, 10) }, // May 10 → 71d
        { amount: 100, paidAmount: 40, dueDate: new Date(2026, 5, 10) }, // Jun 10 → 40d, open 60
        { amount: 100, paidAmount: 0, dueDate: new Date(2026, 7, 10) }, // future
      ],
      40,
      today
    );
    expect(s.overdueAmount).toBe(160);
    expect(s.overdueDays).toBe(71);
    expect(s.balance).toBe(260);
  });

  it("a prepaying unit (credit) is NEVER shown as overdue", () => {
    // Prepaid the semester: FIFO applied Jan only; Feb was created later with
    // paidAmount 0, so raw overdue would wrongly be 400 — the credit covers it.
    const s = computeUnitSummary(
      [
        { amount: 400, paidAmount: 400, dueDate: new Date(2026, 0, 10) },
        { amount: 400, paidAmount: 0, dueDate: new Date(2026, 1, 10) },
      ],
      2400, // paid the whole semester up front
      today
    );
    expect(s.balance).toBe(-1600);
    expect(s.overdueAmount).toBe(0);
    expect(s.overdueDays).toBe(0);
  });

  it("overdue is capped by the real balance (partial credit)", () => {
    const s = computeUnitSummary(
      [
        { amount: 400, paidAmount: 0, dueDate: new Date(2026, 4, 10) },
        { amount: 400, paidAmount: 0, dueDate: new Date(2026, 5, 10) },
      ],
      500, // paid 500 of 800 → owes 300, even if per-charge detail says 800
      today
    );
    expect(s.balance).toBe(300);
    expect(s.overdueAmount).toBe(300);
    expect(s.overdueDays).toBeGreaterThan(0);
  });

  it("a charge due today is not overdue yet", () => {
    const s = computeUnitSummary(
      [{ amount: 100, paidAmount: 0, dueDate: new Date(2026, 6, 20, 8) }],
      0,
      today
    );
    expect(s.overdueAmount).toBe(0);
    expect(s.overdueDays).toBe(0);
  });
});

describe("agingBucket", () => {
  it("buckets by days overdue", () => {
    expect(agingBucket(0)).toBe("al_dia");
    expect(agingBucket(1)).toBe("d30");
    expect(agingBucket(30)).toBe("d30");
    expect(agingBucket(31)).toBe("d60");
    expect(agingBucket(60)).toBe("d60");
    expect(agingBucket(90)).toBe("d90");
    expect(agingBucket(91)).toBe("d90plus");
  });
});

describe("computeAgingReport", () => {
  const mk = (overdueAmount: number, overdueDays: number) => ({
    summary: { overdueAmount, overdueDays },
  });

  it("buckets units by their oldest overdue days and sums overdue amounts", () => {
    const rows = computeAgingReport([
      mk(100000, 10), // d30
      mk(50000, 25), // d30
      mk(200000, 45), // d60
      mk(300000, 95), // d90plus
      mk(0, 0), // al día — excluded
    ]);
    expect(rows.map((r) => [r.bucket, r.count, r.amount])).toEqual([
      ["d30", 2, 150000],
      ["d60", 1, 200000],
      ["d90", 0, 0],
      ["d90plus", 1, 300000],
    ]);
  });

  it("returns all-zero buckets when nothing is overdue", () => {
    const rows = computeAgingReport([mk(0, 0)]);
    expect(rows.every((r) => r.count === 0 && r.amount === 0)).toBe(true);
  });
});

describe("interesMora", () => {
  it("computes simple monthly interest on the overdue base", () => {
    expect(interesMora(1_000_000, 2.1)).toBe(21000);
    expect(interesMora(350_000, 2)).toBe(7000);
  });
  it("rounds to the nearest peso", () => {
    expect(interesMora(333_333, 2.1)).toBe(7000); // 6999.993 → 7000
  });
  it("returns 0 for empty base or invalid rate", () => {
    expect(interesMora(0, 2.1)).toBe(0);
    expect(interesMora(-500, 2.1)).toBe(0);
    expect(interesMora(100000, 0)).toBe(0);
    expect(interesMora(100000, -1)).toBe(0);
  });
});

describe("parseNumericToken (bulk import)", () => {
  it("parses Colombian thousands format as fee", () => {
    expect(parseNumericToken("350.000")).toEqual({ kind: "fee", value: 350000 });
    expect(parseNumericToken("$1.250.000")).toEqual({ kind: "fee", value: 1250000 });
  });
  it("parses plain integers >= 1000 as fee", () => {
    expect(parseNumericToken("350000")).toEqual({ kind: "fee", value: 350000 });
  });
  it("parses small decimals as coeficiente", () => {
    expect(parseNumericToken("1,25")).toEqual({ kind: "coef", value: 1.25 });
    expect(parseNumericToken("0.85")).toEqual({ kind: "coef", value: 0.85 });
    expect(parseNumericToken("2")).toEqual({ kind: "coef", value: 2 });
  });
  it("rejects plain text and ambiguous values", () => {
    expect(parseNumericToken("Apto 101")).toBeNull();
    expect(parseNumericToken("María Pérez")).toBeNull();
    expect(parseNumericToken("")).toBeNull();
    // 100-999: ambiguous (too big for coef, too small for a fee) → text
    expect(parseNumericToken("500")).toBeNull();
  });
});

describe("días de mora en el calendario de Bogotá", () => {
  // Vence el 10 de octubre (mediodía, como lo guarda la app). El servidor corre en UTC.
  const vence = new Date("2026-10-10T12:00:00Z");
  const cargo = [{ amount: 100, paidAmount: 0, dueDate: vence }];

  it("a las 8 p. m. del día de vencimiento en Bogotá (ya es 11 en UTC) la cuenta NO está en mora", () => {
    const ahora = new Date("2026-10-11T01:00:00Z"); // 10 de octubre, 8 p. m. en Bogotá
    const s = computeUnitSummary(cargo, 0, ahora);
    expect(s.overdueAmount).toBe(0);
    expect(s.overdueDays).toBe(0);
    expect(estaVencidoEl(vence, ahora)).toBe(false);
  });

  it("al día siguiente en Bogotá sí está en mora, con un día", () => {
    const ahora = new Date("2026-10-11T13:00:00Z"); // 11 de octubre, 8 a. m. en Bogotá
    const s = computeUnitSummary(cargo, 0, ahora);
    expect(s.overdueAmount).toBe(100);
    expect(s.overdueDays).toBe(1);
    expect(estaVencidoEl(vence, ahora)).toBe(true);
  });
});

describe("pendientesDespuesDelCredito", () => {
  const jan = (d: number) => new Date(2026, 0, d, 12);
  const feb = (d: number) => new Date(2026, 1, d, 12);
  const mar = (d: number) => new Date(2026, 2, d, 12);

  it("sin crédito, devuelve lo abierto de cada cargo", () => {
    const r = pendientesDespuesDelCredito(
      [
        { concept: "Enero", amount: 300, paidAmount: 100, dueDate: jan(10) },
        { concept: "Febrero", amount: 300, paidAmount: 0, dueDate: feb(10) },
      ],
      100
    );
    expect(r.map((c) => [c.concept, c.pendiente])).toEqual([
      ["Enero", 200],
      ["Febrero", 300],
    ]);
  });

  it("un crédito no imputado se descuenta FIFO: el detalle suma el saldo y omite lo ya cubierto", () => {
    // Pagó 500: 200 quedaron imputados a Enero y 300 aún no tienen cargo que cubrir. Saldo = 900 - 500 = 400.
    const r = pendientesDespuesDelCredito(
      [
        { concept: "Enero", amount: 300, paidAmount: 200, dueDate: jan(10) },
        { concept: "Febrero", amount: 300, paidAmount: 0, dueDate: feb(10) },
        { concept: "Marzo", amount: 300, paidAmount: 0, dueDate: mar(10) },
      ],
      500
    );
    expect(r.map((c) => [c.concept, c.pendiente])).toEqual([
      ["Febrero", 100],
      ["Marzo", 300],
    ]);
    expect(r.reduce((s, c) => s + c.pendiente, 0)).toBe(400);
  });
});

describe("días de mora con saldo a favor sin imputar", () => {
  it("cuenta desde la primera cuota que el saldo no cubre, no desde la que ya cubre", () => {
    const cargos = [
      { amount: 400, paidAmount: 0, dueDate: new Date("2026-05-10T12:00:00Z") },
      { amount: 400, paidAmount: 0, dueDate: new Date("2026-06-10T12:00:00Z") },
    ];
    const s = computeUnitSummary(cargos, 500, new Date("2026-07-20T17:00:00Z"));
    expect(s).toMatchObject({ balance: 300, overdueAmount: 300, overdueDays: 40 });
  });
});

describe("intereses al corte", () => {
  const cuota = (mes: string, extra = {}) => ({ type: "admin", amount: 1_000_000, paidAmount: 0, dueDate: new Date(`2026-${mes}-10T12:00:00Z`), ...extra });
  const marzo = corteDeIntereses(2026, 3, new Date("2026-05-02T17:00:00Z"))!;

  it("el corte es el último día del mes, o hoy en Bogotá si está en curso; un mes futuro no se liquida", () => {
    expect(marzo.toISOString()).toBe("2026-03-31T12:00:00.000Z");
    expect(corteDeIntereses(2026, 3, new Date("2026-03-15T17:00:00Z"))!.toISOString()).toBe("2026-03-15T12:00:00.000Z");
    // 31 de marzo, 8 p. m. en Bogotá: en UTC ya es abril, pero abril no ha empezado.
    expect(corteDeIntereses(2026, 4, new Date("2026-04-01T01:00:00Z"))).toBeNull();
  });
  it("mes completo en mora: tasa completa; la cuota del mes, solo los días vencidos", () => {
    expect(interesDelMes([cuota("02")], 0, 2, 2026, 3, marzo)).toBe(20_000);
    expect(interesDelMes([cuota("03")], 0, 2, 2026, 3, marzo)).toBe(Math.round((20_000 * 21) / 31));
    expect(interesDelMes([cuota("04")], 0, 2, 2026, 3, marzo)).toBe(0); // vence después del corte
  });
  it("no cobra sobre intereses anteriores ni sobre lo que cubre un saldo a favor", () => {
    const conInteres = [cuota("02"), cuota("02", { type: "interes", amount: 50_000 })];
    expect(interesDelMes(conInteres, 0, 2, 2026, 3, marzo)).toBe(20_000);
    expect(interesDelMes([cuota("02")], 400_000, 2, 2026, 3, marzo)).toBe(12_000);
    expect(interesDelMes([cuota("02")], 1_500_000, 2, 2026, 3, marzo)).toBe(0);
  });
});

describe("montos y porcentajes escritos a mano", () => {
  it("entiende las formas usuales de escribir pesos", () => {
    for (const t of ["350000", "350.000", "$350.000", "$ 350.000", "350,000", "350.000,00", "350,000.00", "COP 350.000", " 350 000 "]) {
      expect(parseMontoCOP(t), t).toBe(350_000);
    }
    expect(parseMontoCOP("1.250.000")).toBe(1_250_000);
    expect(parseMontoCOP("1,250,000.50")).toBe(1_250_001);
  });
  it("lo que no se entiende es null, nunca otro valor", () => {
    for (const t of ["", "abc", "1.5", "350.00", "1.234.56", "1.234,567", "-350.000", "3.50.000", "350.000 pesos"]) expect(parseMontoCOP(t), t).toBeNull();
  });
  it("en un porcentaje el punto y la coma son decimales", () => {
    expect(["1.25", "1,25", "1,25 %", "2", "0.8543"].map(parsePorcentaje)).toEqual([1.25, 1.25, 1.25, 2, 0.8543]);
    expect(["", "x", "1.2.3", "-1"].map(parsePorcentaje)).toEqual([null, null, null, null]);
  });
});

describe("líneas pegadas de unidades", () => {
  it("la coma decimal no parte el coeficiente", () => {
    expect(partirLineaDeUnidad("Apto 101, María, maria@x.com, 1,25, 350.000")).toEqual(["Apto 101", "María", "maria@x.com", "1,25", "350.000"]);
    expect(partirLineaDeUnidad("Apto 101,María,1,350000")).toEqual(["Apto 101", "María", "1", "350000"]);
    expect(partirLineaDeUnidad("Apto 1, 0,012345")).toEqual(["Apto 1", "0,012345"]);
    expect(partirLineaDeUnidad("Apto 1;Pérez;1,234;350,000")).toEqual(["Apto 1", "Pérez", "1,234", "350,000"]);
    expect(partirLineaDeUnidad("Apto 1, 1,25%")).toEqual(["Apto 1", "1,25"]);
  });
  it("0,854 y 0.854 son coeficientes; 350,000 es una cuota", () => {
    expect(["0,854", "0.854", "1,234", "350,000"].map(parseNumericToken)).toEqual([
      { kind: "coef", value: 0.854 }, { kind: "coef", value: 0.854 }, { kind: "coef", value: 1.234 }, { kind: "fee", value: 350_000 },
    ]);
  });
  it("reconoce teléfonos y no los confunde con cuotas", () => {
    expect(["3001112233", "+57 300 111 2233", "300-111-2233", "6012345678"].map(parseTelefono)).toEqual(["3001112233", "3001112233", "3001112233", "6012345678"]);
    expect(["350000", "1.250.000", "Apto 301", "3500000"].map(parseTelefono)).toEqual([null, null, null, null]);
  });
});
