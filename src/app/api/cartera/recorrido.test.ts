import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * La cartera de punta a punta, como la usa un administrador: las rutas de verdad, con Prisma y Postgres de verdad (PGlite). Aquí no
 * se simula ni la base ni las cuentas: se cuadra la plata después de cada paso.
 */
const { caja, sesion, ia } = vi.hoisted(() => {
  process.env.DEMO_MODE = "false";
  return { caja: { db: null as unknown }, sesion: { userId: "u1" }, ia: vi.fn() };
});
vi.mock("@/lib/db", () => ({
  get db() {
    return caja.db;
  },
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: sesion.userId } }) }));
vi.mock("@/lib/cartera-server", () => ({ requireCartera: async () => ({ userId: sesion.userId, accessStatus: "active" }) }));
vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: async () => {} }));
vi.mock("@/lib/ai-client", () => ({ generateWithClaude: ia }));

import { SENTENCIAS_ADMIN } from "@/lib/ensure-admin-schema";
import { computeAgingReport } from "@/lib/cartera";
import { aplicacionesDe } from "@/lib/cartera-movimientos";
import { abrirPostgresDePrueba, type PostgresDePrueba } from "@/lib/pruebas/postgres-de-prueba";
import * as cartera from "./route";
import * as causar from "./causar/route";
import * as cobros from "./charges/route";
import * as intereses from "./intereses/route";
import * as pagos from "./payments/route";
import * as carta from "./carta/route";
import * as unidad from "./unit/[unitId]/route";
import * as unidades from "@/app/api/properties/[propertyId]/units/route";

let base: PostgresDePrueba | null = null;
base = await abrirPostgresDePrueba(SENTENCIAS_ADMIN);
const db = () => caja.db as PrismaClient;

type Resumen = { charged: number; paid: number; balance: number; overdueAmount: number; overdueDays: number };
type Fila = { id: string; label: string; phone: string | null; email: string | null; coeficiente: number | null; monthlyFee: number | null; summary: Resumen };

/** Petición con la forma mínima que leen las rutas (nextUrl + json). */
const pet = (url: string, method = "GET", body?: unknown) => {
  const u = new URL(url, "http://x");
  return { nextUrl: u, url: u.href, method, json: async () => JSON.parse(JSON.stringify(body ?? {})) } as never;
};
const P = "prop1";
const ctx = { params: Promise.resolve({ propertyId: P }) };
const leer = async (r: Response) => ({ estado: r.status, ...(await r.json()) });

const api = {
  ver: async () => (await leer(await cartera.GET(pet(`/api/cartera?propertyId=${P}`)))) as unknown as { units: Fila[]; kpis: Record<string, number> },
  importar: async (lines: string) => leer(await unidades.POST(pet("/", "POST", { lines }), ctx)),
  causar: async (month: number, year = 2026, dueDay = 10) => leer(await causar.POST(pet("/", "POST", { propertyId: P, month, year, dueDay }))),
  anularMes: async (month: number, type = "admin", year = 2026) => leer(await causar.DELETE(pet(`/?propertyId=${P}&type=${type}&month=${month}&year=${year}`, "DELETE"))),
  cobrar: async (unitId: string, amount: number, dueDate: string, concept = "Cuota extraordinaria") =>
    leer(await cobros.POST(pet("/", "POST", { propertyId: P, unitId, concept, amount, dueDate, type: "extraordinaria" }))),
  anularCobro: async (id: string) => leer(await cobros.DELETE(pet(`/?id=${id}`, "DELETE"))),
  pagar: async (unitId: string, amount: number, extra: Record<string, unknown> = {}) =>
    leer(await pagos.POST(pet("/", "POST", { propertyId: P, unitId, amount, method: "transferencia", ...extra }))),
  anularPago: async (id: string) => leer(await pagos.DELETE(pet(`/?id=${id}`, "DELETE"))),
  liquidar: async (month: number, rate: number, year = 2026) => leer(await intereses.POST(pet("/", "POST", { propertyId: P, month, year, rate }))),
};

/** Lo que tiene que cumplirse SIEMPRE, mirando las filas de la base y no solo lo que dice la pantalla. */
async function cuadrar(momento = "") {
  const [cargos, abonos, vista] = await Promise.all([
    db().charge.findMany({ where: { propertyId: P } }),
    db().unitPayment.findMany({ where: { propertyId: P } }),
    api.ver(),
  ]);
  const aplicado = new Map<string, number>();
  for (const p of abonos) {
    const suyas = aplicacionesDe(p.allocations);
    const usado = suyas.reduce((s, a) => s + a.amount, 0);
    expect(usado, `${momento}: un pago no aplica más de lo que vale`).toBeLessThanOrEqual(p.amount);
    for (const a of suyas) aplicado.set(a.chargeId, (aplicado.get(a.chargeId) ?? 0) + a.amount);
  }
  for (const c of cargos) {
    expect(c.paidAmount, `${momento}: lo pagado de «${c.concept}» es la suma de los abonos`).toBe(aplicado.get(c.id) ?? 0);
    expect(c.paidAmount, `${momento}: nada negativo`).toBeGreaterThanOrEqual(0);
    expect(c.paidAmount, `${momento}: ningún cobro pagado de más`).toBeLessThanOrEqual(c.amount);
    aplicado.delete(c.id);
  }
  expect([...aplicado.keys()], `${momento}: ningún abono apunta a un cobro borrado`).toEqual([]);

  const cobrado = cargos.reduce((s, c) => s + c.amount, 0);
  const pagado = abonos.reduce((s, p) => s + p.amount, 0);
  expect(vista.units.reduce((s, u) => s + u.summary.balance, 0), `${momento}: la suma de las unidades es el total`).toBe(cobrado - pagado);
  expect(vista.kpis.totalOwed).toBe(vista.units.reduce((s, u) => s + Math.max(0, u.summary.balance), 0));
  for (const u of vista.units) {
    const abiertos = cargos.filter((c) => c.unitId === u.id).reduce((s, c) => s + c.amount - c.paidAmount, 0);
    // Con saldo a favor no puede haber cobros abiertos, y sin él lo abierto es exactamente el saldo.
    expect(abiertos, `${momento}: ${u.label}`).toBe(Math.max(0, u.summary.balance));
    expect(u.summary.overdueAmount).toBeLessThanOrEqual(Math.max(0, u.summary.balance));
  }
  return vista;
}

const hoyEs = (iso: string) => vi.setSystemTime(new Date(iso));

describe.skipIf(!base)("recorrido de la cartera contra un Postgres real", () => {
  beforeAll(() => {
    caja.db = base!.db;
    vi.useFakeTimers({ toFake: ["Date"] });
  });
  afterAll(async () => {
    vi.useRealTimers();
    await base?.cerrar();
  });
  beforeEach(async () => {
    hoyEs("2026-03-31T17:00:00Z");
    sesion.userId = "u1";
    ia.mockReset().mockResolvedValue({ text: "ASUNTO: Recordatorio\n\nCarta" });
    await db().user.deleteMany();
    await db().rateLimit.deleteMany();
    for (const id of ["u1", "u2"]) await db().user.create({ data: { id, email: `${id}@x.co` } });
    await db().property.create({ data: { id: P, userId: "u1", name: "Los Pinos" } as never });
    await db().property.create({ data: { id: "ajena", userId: "u2", name: "Otra" } as never });
  });

  const tresUnidades = async () => {
    await api.importar("Apto 101, Ana, ana@x.co, 3001112233, 1,25, 300.000\nApto 102, Beto, beto@x.co, 200.000\nApto 103, Caro, caro@x.co, 100.000");
    const { units } = await api.ver();
    return Object.fromEntries(units.map((u) => [u.label.slice(-3), u.id])) as Record<"101" | "102" | "103", string>;
  };
  const saldos = async () => Object.fromEntries((await api.ver()).units.map((u) => [u.label.slice(-3), u.summary.balance]));

  it("importar: el teléfono no es una cuota, 1,25 es 1,25 y repetir el listado no duplica unidades", async () => {
    const lista = [
      "Apto 101, María Pérez, maria@correo.com, 3001112233", // el ejemplo que sale en la pantalla
      "Apto 102\tJuan\tjuan@correo.com\t1,25\t350.000",
      "Apto 103, Ana, ana@correo.com, 0,8543, $420.000",
      "Apto 104, Ana, ana@correo.com, 1, 350000", // la misma dueña con dos apartamentos
      "Local 1",
    ].join("\n");
    expect(await api.importar(lista)).toMatchObject({ estado: 201, created: 5, skipped: 0 });
    const { units } = await api.ver();
    const datos = units.map((u) => [u.label, u.phone, u.coeficiente, u.monthlyFee]);
    expect(datos).toEqual([
      ["Apto 101", "3001112233", null, null],
      ["Apto 102", null, 1.25, 350_000],
      ["Apto 103", null, 0.8543, 420_000],
      ["Apto 104", null, 1, 350_000],
      ["Local 1", null, null, null],
    ]);
    expect(await api.importar(lista)).toMatchObject({ created: 0, skipped: 5 });
    expect((await api.ver()).units).toHaveLength(5);
  });

  it("causar dos veces no duplica; un pago parcial, el total y uno de más dejan los saldos exactos", async () => {
    const u = await tresUnidades();
    expect(await api.causar(3)).toMatchObject({ created: 3 });
    expect(await api.causar(3)).toMatchObject({ created: 0, skippedExisting: 3 });
    expect((await cuadrar("causado")).kpis).toMatchObject({ totalOwed: 600_000, chargedThisMonth: 600_000, collectedThisMonth: 0 });

    expect(await api.pagar(u["101"], 120_000)).toMatchObject({ estado: 201, applied: 120_000, credit: 0 }); // abono
    expect(await api.pagar(u["102"], 200_000)).toMatchObject({ applied: 200_000, credit: 0 }); // total
    expect(await api.pagar(u["103"], 250_000)).toMatchObject({ applied: 100_000, credit: 150_000 }); // paga de más
    const v = await cuadrar("pagado");
    expect(await saldos()).toEqual({ "101": 180_000, "102": 0, "103": -150_000 });
    expect(v.kpis).toMatchObject({ totalOwed: 180_000, collectedThisMonth: 570_000, overdueUnits: 1 });
  });

  it("el saldo a favor se aplica solo a las cuotas y cobros nuevos, y nunca aparece en mora", async () => {
    const u = await tresUnidades();
    await api.pagar(u["101"], 750_000); // paga por adelantado, sin nada causado
    expect(await saldos()).toMatchObject({ "101": -750_000 });
    expect(await api.causar(1)).toMatchObject({ creditApplied: 300_000 });
    await api.causar(2);
    await cuadrar("dos meses");
    await api.causar(3); // solo alcanza para 150.000 de marzo
    const { units } = await cuadrar("tres meses");
    const s = units.find((x) => x.id === u["101"])!.summary;
    expect(s).toMatchObject({ balance: 150_000, overdueAmount: 150_000, overdueDays: 21 }); // mora de marzo, no de enero

    await api.pagar(u["102"], 1_000_000);
    await cuadrar("adelanto con deuda");
    await api.cobrar(u["102"], 400_000, "2026-04-15");
    await cuadrar("cobro extra cubierto por el saldo");
    expect(await saldos()).toMatchObject({ "102": 0 });
  });

  it("intereses: proporcionales a los días, sobre capital, una vez por mes y nunca sobre lo ya pagado", async () => {
    const u = await tresUnidades();
    await api.causar(2);
    await api.causar(3);
    await api.pagar(u["102"], 400_000); // al día
    await api.pagar(u["103"], 100_000); // debe marzo
    // 101 debe febrero (31 días de marzo) y marzo (del 11 al 31: 21 días); 103 solo marzo.
    const esperado101 = Math.round((300_000 + (300_000 * 21) / 31) * 0.02);
    const esperado103 = Math.round(((100_000 * 21) / 31) * 0.02);
    expect(await api.liquidar(3, 2)).toMatchObject({ created: 2, total: esperado101 + esperado103 });
    expect(await api.liquidar(3, 2)).toMatchObject({ created: 0, skippedExisting: 2 }); // no se cobran dos veces
    await cuadrar("intereses de marzo");

    hoyEs("2026-04-30T17:00:00Z");
    // Abril: 30 días sobre el capital (600.000), sin contar los intereses de marzo.
    await api.pagar(u["103"], 100_000 + esperado103);
    expect(await api.liquidar(4, 2)).toMatchObject({ created: 1, total: 12_000 });
    await cuadrar("intereses de abril");
    expect((await api.liquidar(5, 2)).estado).toBe(400); // mayo no ha empezado
    expect((await api.liquidar(4, 21)).estado).toBe(400); // 2,1 mal escrito
  });

  it("con la tasa mal puesta: se anulan los intereses del mes y se liquidan de nuevo", async () => {
    await tresUnidades();
    await api.causar(2);
    const mal = await api.liquidar(2, 4);
    expect(await api.anularMes(2, "interes")).toMatchObject({ deleted: 3, total: mal.total });
    expect(await api.liquidar(2, 2)).toMatchObject({ created: 3, total: Math.round(mal.total / 2) });
    await cuadrar("reliquidado");
  });

  it("anular un pago devuelve la deuda exacta, y el saldo a favor de otro pago cubre lo que quedó abierto", async () => {
    const u = await tresUnidades();
    await api.causar(3);
    const primero = await api.pagar(u["101"], 300_000);
    await api.pagar(u["101"], 200_000); // todo a favor
    expect(await saldos()).toMatchObject({ "101": -200_000 });
    expect((await api.anularPago(primero.id)).estado).toBe(200);
    await cuadrar("pago anulado");
    expect(await saldos()).toMatchObject({ "101": 100_000 });
    expect((await api.anularPago(primero.id)).estado).toBe(404); // doble clic
    await cuadrar("doble clic");
  });

  it("anular una cuota ya pagada no toca los pagos: la plata pasa a otro cobro o queda a favor", async () => {
    const u = await tresUnidades();
    await api.causar(2);
    await api.pagar(u["101"], 350_000);
    await api.causar(3); // febrero 300 pagado, marzo 50 abonado
    const cobrosDe = async () => (await leer(await unidad.GET(pet("/"), { params: Promise.resolve({ unitId: u["101"] }) }))) as unknown as { charges: { id: string; month: number; paidAmount: number }[] };
    const febrero = (await cobrosDe()).charges.find((c) => c.month === 2)!;
    expect(await api.anularCobro(febrero.id)).toMatchObject({ estado: 200, released: 300_000 });
    await cuadrar("cuota anulada");
    expect(await saldos()).toMatchObject({ "101": -50_000 });
    expect((await cobrosDe()).charges.map((c) => c.paidAmount)).toEqual([300_000]);
    expect((await api.anularCobro(febrero.id)).estado).toBe(404);
  });

  it("causó el mes equivocado: lo anula completo, causa el correcto y los pagos siguen ahí", async () => {
    const u = await tresUnidades();
    await api.causar(4);
    await api.pagar(u["102"], 200_000);
    expect(await api.anularMes(4)).toMatchObject({ deleted: 3, total: 600_000, released: 200_000 });
    await cuadrar("mes anulado");
    expect(await saldos()).toEqual({ "101": 0, "102": -200_000, "103": 0 });
    await api.causar(3);
    await cuadrar("mes correcto");
    expect(await saldos()).toEqual({ "101": 300_000, "102": 0, "103": 100_000 });
  });

  it("cartera por edades: cada unidad en su tramo y los tramos suman lo vencido", async () => {
    const u = await tresUnidades();
    for (const m of [1, 2, 3]) await api.causar(m);
    await api.pagar(u["102"], 400_000); // debe solo marzo
    await api.pagar(u["103"], 100_000); // debe febrero y marzo
    const { units } = await cuadrar("tres meses");
    expect(units.map((x) => x.summary.overdueDays)).toEqual([80, 21, 49]);
    const tramos = computeAgingReport(units);
    expect(tramos.map((t) => [t.bucket, t.count, t.amount])).toEqual([["d30", 1, 200_000], ["d60", 1, 200_000], ["d90", 1, 900_000], ["d90plus", 0, 0]]);
    expect(tramos.reduce((s, t) => s + t.amount, 0)).toBe(units.reduce((s, x) => s + x.summary.overdueAmount, 0));
  });

  it("carta de cobro: el detalle que recibe la IA suma la deuda, y una unidad al día no la genera", async () => {
    const u = await tresUnidades();
    await api.causar(2);
    await api.causar(3);
    await api.pagar(u["101"], 450_000);
    await api.pagar(u["102"], 400_000);
    const pedir = async (unitId: string) => leer(await carta.POST(pet("/", "POST", { action: "draft", unitId, tone: "recordatorio" })));
    expect(await pedir(u["101"])).toMatchObject({ estado: 200, subject: "Recordatorio" });
    const datos = ia.mock.calls[0][1] as string;
    expect(datos).toContain("Deuda total: $150.000");
    expect(datos).toContain("Administración marzo 2026: $150.000");
    expect(datos).not.toContain("febrero");
    expect((await pedir(u["102"])).estado).toBe(400);
  });

  it("reintentar un pago con la misma clave no lo duplica, y las fechas quedan en el día correcto", async () => {
    const u = await tresUnidades();
    const idempotencyKey = "3f2a9c1e-7b4d-4e8a-9c2f-1a2b3c4d5e6f";
    const uno = await api.pagar(u["101"], 50_000, { idempotencyKey });
    expect(await api.pagar(u["101"], 50_000, { idempotencyKey })).toMatchObject({ estado: 200, id: uno.id, repetido: true });
    expect(await db().unitPayment.count()).toBe(1);
    await api.pagar(u["102"], 10_000, { receivedAt: "2026-03-01" }); // el día 1 es recaudo de marzo, no de febrero
    expect((await api.ver()).kpis.collectedThisMonth).toBe(60_000);
    expect((await api.pagar(u["102"], 10_000, { receivedAt: "2062-03-01" })).estado).toBe(400);
  });

  it("causar un mes que viene no infla lo causado este mes", async () => {
    await tresUnidades();
    await api.causar(3);
    await api.causar(4);
    expect((await api.ver()).kpis).toMatchObject({ chargedThisMonth: 600_000, totalOwed: 1_200_000, overdueUnits: 3 });
  });

  it("otra cuenta no puede ver, cobrar, pagar ni anular nada de esta propiedad", async () => {
    const u = await tresUnidades();
    await api.causar(3);
    const pago = await api.pagar(u["101"], 100_000);
    const cobro = await db().charge.findFirstOrThrow({ where: { unitId: u["101"] } });
    sesion.userId = "u2";
    const intentos = [
      await cartera.GET(pet(`/?propertyId=${P}`)),
      await causar.POST(pet("/", "POST", { propertyId: P, month: 4, year: 2026 })),
      await causar.DELETE(pet(`/?propertyId=${P}&month=3&year=2026`, "DELETE")),
      await cobros.POST(pet("/", "POST", { propertyId: P, unitId: u["101"], concept: "x", amount: 1000 })),
      await cobros.POST(pet("/", "POST", { propertyId: "ajena", unitId: u["101"], concept: "x", amount: 1000 })),
      await cobros.DELETE(pet(`/?id=${cobro.id}`, "DELETE")),
      await pagos.POST(pet("/", "POST", { propertyId: P, unitId: u["101"], amount: 1000 })),
      await pagos.DELETE(pet(`/?id=${pago.id}`, "DELETE")),
      await intereses.POST(pet("/", "POST", { propertyId: P, month: 3, year: 2026, rate: 2 })),
      await unidad.GET(pet("/"), { params: Promise.resolve({ unitId: u["101"] }) }),
      await carta.POST(pet("/", "POST", { action: "draft", unitId: u["101"], tone: "recordatorio" })),
      await unidades.PATCH(pet("/", "PATCH", { id: u["101"], monthlyFee: 1 }), ctx),
    ];
    expect(intentos.map((r) => r.status)).toEqual(intentos.map(() => 404));
    sesion.userId = "u1";
    await cuadrar("nada cambió");
    expect(await saldos()).toEqual({ "101": 200_000, "102": 200_000, "103": 100_000 });
  });

  it("doce meses de operaciones al azar: la cartera cuadra después de cada una", async () => {
    const u = Object.values(await tresUnidades());
    let semilla = 20260331;
    const azar = (n: number) => (semilla = (semilla * 1103515245 + 12345) % 2147483648) % n;
    const vivos: string[] = [];
    for (let i = 0; i < 90; i++) {
      const mes = 1 + azar(12);
      hoyEs(`2026-${String(mes).padStart(2, "0")}-28T17:00:00Z`);
      const paso = azar(10);
      if (paso <= 2) await api.causar(mes);
      else if (paso <= 5) vivos.push((await api.pagar(u[azar(3)], 10_000 + azar(500_000))).id);
      else if (paso === 6) await api.cobrar(u[azar(3)], 1_000 + azar(300_000), `2026-${String(mes).padStart(2, "0")}-15`);
      else if (paso === 7) await api.liquidar(mes, 1 + azar(3));
      else if (paso === 8 && vivos.length) await api.anularPago(vivos.splice(azar(vivos.length), 1)[0]);
      else if (paso === 9) await api.anularMes(mes, azar(2) ? "admin" : "interes");
      await cuadrar(`paso ${i} (operación ${paso}, mes ${mes})`);
    }
    expect(await db().unitPayment.count()).toBe(vivos.length);
  }, 60_000);

  it("una copropiedad grande: sumas por encima de 2.147 millones no se desbordan", async () => {
    const u = await tresUnidades();
    for (let i = 0; i < 4; i++) await api.cobrar(u["101"], 1_000_000_000, "2026-03-05", `Obra ${i}`);
    for (let i = 0; i < 3; i++) await api.pagar(u["101"], 1_000_000_000);
    expect((await cuadrar("grande")).kpis).toMatchObject({ totalOwed: 1_000_000_000, collectedThisMonth: 3_000_000_000 });
  });
});
