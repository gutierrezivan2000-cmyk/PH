import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as XLSX from "xlsx";
import type { PrismaClient } from "@/generated/prisma/client";

/** El presupuesto de punta a punta con Postgres de verdad (PGlite): rubros, movimientos, ejecución, fondo y el Excel del contador. */
const { caja, sesion } = vi.hoisted(() => {
  process.env.DEMO_MODE = "false";
  return { caja: { db: null as unknown }, sesion: { userId: "u1" } };
});
vi.mock("@/lib/db", () => ({
  get db() {
    return caja.db;
  },
}));
vi.mock("@/lib/cartera-server", () => ({ requireCartera: async () => ({ userId: sesion.userId, accessStatus: "active" }) }));
vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: async () => {} }));

import { SENTENCIAS_ADMIN } from "@/lib/ensure-admin-schema";
import type { BudgetExecution } from "@/lib/presupuesto";
import { abrirPostgresDePrueba } from "@/lib/pruebas/postgres-de-prueba";
import * as presupuesto from "./route";
import * as movimientos from "./movimientos/route";
import * as exportar from "./export/route";

const base = await abrirPostgresDePrueba(SENTENCIAS_ADMIN);
const db = () => caja.db as PrismaClient;
const pet = (url: string, body?: unknown) => ({ nextUrl: new URL(url, "http://x"), json: async () => JSON.parse(JSON.stringify(body ?? {})) }) as never;
const leer = async (r: Response) => ({ estado: r.status, ...(await r.json()) });

const ver = async (year = 2026) =>
  (await leer(await presupuesto.GET(pet(`/?propertyId=p1&year=${year}`)))) as unknown as { estado: number; items: { id: string }[]; entries: { id: string }[]; execution: BudgetExecution };
const guardar = async (items: unknown, year = 2026) => leer(await presupuesto.PUT(pet("/", { propertyId: "p1", year, items })));
const mover = async (type: string, amount: number, date: string, itemId?: string, concept = "Mov") =>
  leer(await movimientos.POST(pet("/", { propertyId: "p1", type, amount, date, itemId, concept })));

const RUBROS = [
  { id: "cuotas", concept: "Cuotas de administración", group: "ingreso", budgeted: 120_000_000 },
  { id: "vig", concept: "Vigilancia", group: "gasto", budgeted: 80_000_000 },
  { id: "aseo", concept: "Aseo", group: "gasto", budgeted: 20_000_000 },
];

describe.skipIf(!base)("recorrido del presupuesto contra un Postgres real", () => {
  beforeAll(() => {
    caja.db = base!.db;
  });
  afterAll(async () => {
    await base?.cerrar();
  });
  beforeEach(async () => {
    sesion.userId = "u1";
    await db().user.deleteMany();
    for (const id of ["u1", "u2"]) await db().user.create({ data: { id, email: `${id}@x.co` } });
    await db().property.create({ data: { id: "p1", userId: "u1", name: "Los Pinos" } as never });
    await guardar(RUBROS);
  });

  it("la ejecución por rubro suma los movimientos del año y nada más; el resultado no mezcla el fondo", async () => {
    await mover("ingreso", 10_000_000, "2026-01-31", "cuotas");
    await mover("ingreso", 9_500_000, "2026-02-28", "cuotas");
    await mover("gasto", 6_600_000, "2026-01-15", "vig");
    await mover("gasto", 300_000, "2026-12-31"); // sin rubro, último día del año
    await mover("gasto", 1_000_000, "2025-12-31", "vig"); // es de 2025
    await mover("fondo_aporte", 500_000, "2026-03-01");
    const { execution: e, entries } = await ver();
    expect(entries).toHaveLength(5);
    expect(e.ingresos).toMatchObject({ budgeted: 120_000_000, executed: 19_500_000 });
    expect(e.gastos).toMatchObject({ budgeted: 100_000_000, executed: 6_900_000 });
    expect(e.gastos.rows.map((r) => [r.concept, r.executed])).toEqual([["Vigilancia", 6_600_000], ["Aseo", 0], ["Otros gastos (sin rubro)", 300_000]]);
    expect(e.resultado).toBe(12_600_000);
    expect(e.gastos.rows.reduce((s, r) => s + r.executed, 0)).toBe(e.gastos.executed);
  });

  it("el fondo arrastra el saldo de años anteriores: en enero no vuelve a cero", async () => {
    await mover("fondo_aporte", 3_000_000, "2024-12-31");
    await mover("fondo_retiro", 1_200_000, "2025-06-01");
    const enero = (await ver()).execution.fondo;
    expect(enero).toEqual({ required: 1_000_000, anterior: 1_800_000, aportes: 0, retiros: 0, balance: 1_800_000, compliant: true });
    await mover("fondo_aporte", 200_000, "2026-02-01");
    expect((await ver()).execution.fondo).toMatchObject({ anterior: 1_800_000, aportes: 200_000, balance: 2_000_000 });
    expect((await ver(2025)).execution.fondo).toMatchObject({ anterior: 3_000_000, retiros: 1_200_000, balance: 1_800_000 });
  });

  it("no se puede retirar del fondo más de lo que tiene", async () => {
    await mover("fondo_aporte", 500_000, "2026-01-10");
    const r = await mover("fondo_retiro", 600_000, "2026-02-10");
    expect(r).toMatchObject({ estado: 400, error: expect.stringContaining("$500.000") });
    expect(await mover("fondo_retiro", 500_000, "2026-02-10")).toMatchObject({ estado: 201 });
    expect((await ver()).execution.fondo.balance).toBe(0);
  });

  it("una petición sin rubros no borra el presupuesto; quitar un rubro conserva sus movimientos", async () => {
    await mover("gasto", 700_000, "2026-01-15", "aseo");
    expect((await guardar(undefined)).estado).toBe(400);
    expect((await guardar(Array.from({ length: 201 }, (_, i) => ({ id: `r${i}`, concept: "x", group: "gasto", budgeted: 1 })))).estado).toBe(400);
    expect((await ver()).items).toHaveLength(3);
    await guardar(RUBROS.slice(0, 2));
    expect((await ver()).execution.gastos).toMatchObject({ budgeted: 80_000_000, executed: 700_000 });
  });

  it("un monto que no cabe se explica en vez de fallar, y borrar un movimiento lo descuenta", async () => {
    expect(await mover("gasto", 5_000_000_000, "2026-01-01")).toMatchObject({ estado: 400, error: expect.stringContaining("varios movimientos") });
    for (let i = 0; i < 2; i++) expect((await mover("gasto", 2_000_000_000, "2026-01-01", "vig")).estado).toBe(201);
    const v = await ver();
    expect(v.execution.gastos.executed).toBe(4_000_000_000);
    await movimientos.DELETE(pet(`/?id=${v.entries[0].id}`));
    expect((await ver()).execution.gastos.executed).toBe(2_000_000_000);
  });

  it("el Excel lleva las mismas cifras que la pantalla", async () => {
    await mover("ingreso", 10_000_000, "2026-01-31", "cuotas");
    await mover("gasto", 6_600_000, "2026-01-15", "vig", "Vigilancia enero");
    await mover("fondo_aporte", 900_000, "2025-03-01");
    const r = await exportar.GET(pet("/?propertyId=p1&year=2026"));
    expect(r.status).toBe(200);
    const libro = XLSX.read(Buffer.from(await r.arrayBuffer()));
    const hoja = (i: number) => XLSX.utils.sheet_to_json<(string | number)[]>(libro.Sheets[libro.SheetNames[i]], { header: 1 });
    const fila = (t: string) => hoja(0).find((f) => String(f[0]).startsWith(t));
    expect(fila("Total ingresos")!.slice(1, 3)).toEqual([120_000_000, 10_000_000]);
    expect(fila("Total gastos")!.slice(1, 3)).toEqual([100_000_000, 6_600_000]);
    expect(fila("Saldo que venía")![1]).toBe(900_000);
    expect(fila("Saldo del fondo")![1]).toBe(900_000);
    expect(fila("Cumple mínimo legal")![1]).toBe("NO"); // 900.000 de 1.000.000
    expect(hoja(1).slice(1)).toEqual([
      ["2026-01-15", "Gasto", "Vigilancia enero", "Vigilancia", 6_600_000, ""],
      ["2026-01-31", "Ingreso", "Mov", "Cuotas de administración", 10_000_000, ""],
    ]);
  });

  it("otra cuenta no puede ver, cambiar ni exportar este presupuesto", async () => {
    await mover("gasto", 100_000, "2026-01-15", "vig");
    const [mov] = (await ver()).entries;
    sesion.userId = "u2";
    expect((await ver()).estado).toBe(404);
    expect((await guardar([])).estado).toBe(404);
    expect((await mover("gasto", 1, "2026-01-01")).estado).toBe(404);
    expect((await movimientos.DELETE(pet(`/?id=${mov.id}`))).status).toBe(404);
    expect((await exportar.GET(pet("/?propertyId=p1&year=2026"))).status).toBe(404);
    sesion.userId = "u1";
    expect((await ver()).execution.gastos.executed).toBe(100_000);
  });
});
