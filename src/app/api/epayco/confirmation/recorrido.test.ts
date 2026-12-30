import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

/** Pagar un plan de punta a punta (checkout → ePayco → suscripción), con Postgres de verdad. Solo ePayco está simulado. */
const { caja, epaycoDice, sesion } = vi.hoisted(() => {
  process.env.DEMO_MODE = "false";
  delete process.env.OPEN_TESTING;
  return { caja: { db: null as unknown }, epaycoDice: new Map<string, Record<string, unknown>>(), sesion: { id: "u1" } };
});
vi.mock("@/lib/db", () => ({ get db() { return caja.db; } }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: sesion.id, email: `${sesion.id}@x.co`, name: "Ana" } }) }));
vi.mock("@/lib/epayco", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/epayco")>()),
  verifyTransaction: async (ref: string) => {
    const data = epaycoDice.get(ref);
    return data ? { success: true, status: "ok", data } : { success: false, status: "error", data: null };
  },
}));

import { SENTENCIAS_ADMIN } from "@/lib/ensure-admin-schema";
import { abrirPostgresDePrueba } from "@/lib/pruebas/postgres-de-prueba";
import { finDelPeriodo, unMesDespues } from "@/lib/pagos-suscripcion";
import { verifyTransaction } from "@/lib/epayco";
import { hasActiveAccess } from "@/lib/plan";
import { POST as abrirCheckout } from "../checkout/route";
import { GET as consultarEnCurso, POST as verificar } from "../verificar/route";
import { GET as conciliar } from "../../cron/reconcile-payments/route";
import { GET as avisarPorGet, POST as avisar } from "./route";

const base = await abrirPostgresDePrueba(SENTENCIAS_ADMIN);
const db = () => caja.db as PrismaClient;
const CUST = "11111";
const KEY = "llave-de-sophia";
const DIA = 86_400_000;
const leer = async (r: Response): Promise<{ estado: number } & Record<string, unknown>> => ({ estado: r.status, ...((await r.json()) as Record<string, unknown>) });
const comprar = async (plan: string) => leer(await abrirCheckout({ json: async () => ({ plan }) } as never));
const facturaDe = async (plan: string) => {
  const r = await comprar(plan);
  expect(r.estado, JSON.stringify(r)).toBe(200);
  // La ventana nueva no le entrega la factura al navegador: solo la conoce ePayco, dentro de la sesión.
  expect(r.ventana).toEqual({ pruebas: false, sesion: `sesion-${sesiones.length}` });
  return sesiones.at(-1)!.invoice;
};
/** Las sesiones de pago que ePayco recibió. */
const sesiones: { invoice: string; amount: number }[] = [];
const ePaycoPorDentro = async (u: unknown, o?: { body?: string }) => {
  if (String(u).endsWith("/login")) return Response.json({ token: "t" });
  sesiones.push(JSON.parse(o!.body!));
  return Response.json({ success: true, data: { sessionId: `sesion-${sesiones.length}` } });
};
type Tx = { ref: string; factura: string; monto?: number; cod?: string; prueba?: boolean; comercio?: string };
const registrar = (t: Tx) =>
  epaycoDice.set(t.ref, {
    x_ref_payco: t.ref, x_id_invoice: t.factura, x_amount: String(t.monto ?? 299900), x_currency_code: "COP", x_cod_response: t.cod ?? "1",
    x_test_request: t.prueba ? "TRUE" : "FALSE", x_cust_id_cliente: t.comercio ?? CUST,
  });
const camposDelAviso = (t: Tx, llave: string) => {
  const monto = String(t.monto ?? 299900);
  const firma = createHash("sha256").update(`${CUST}^${llave}^${t.ref}^T${t.ref}^${monto}^COP`).digest("hex");
  return { x_ref_payco: t.ref, x_transaction_id: `T${t.ref}`, x_amount: monto, x_currency_code: "COP", x_signature: firma, x_id_invoice: t.factura };
};
const aviso = async (t: Tx, llave = KEY) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(camposDelAviso(t, llave))) f.set(k, v);
  return leer(await avisar(new Request("http://x/api/epayco/confirmation", { method: "POST", body: f }) as never));
};
const volver = async (ref: string) => leer(await verificar({ json: async () => ({ ref }) } as never));
const enCurso = async () => (await leer(await consultarEnCurso())).pago;
const orden = (ref: string) => db().pendingOrder.findUniqueOrThrow({ where: { ref } });
/** Como si la orden se hubiera abierto hace un rato: la conciliación no toca las recién abiertas. */
const envejecer = (ref: string, ms: number) => db().pendingOrder.update({ where: { ref }, data: { createdAt: new Date(Date.now() - ms) } });
const conciliacion = async () => (await leer(await conciliar(new Request("http://x", { headers: { authorization: "Bearer sec" } }) as never))).planes;
const sub = (id = "u1") => db().subscription.findUnique({ where: { userId: id } });
const diasHasta = (f: Date) => Math.round((f.getTime() - Date.now()) / DIA);

describe("finDelPeriodo", () => {
  const hoy = new Date("2026-12-24T15:00:00Z");
  it("un mes, sin saltarse los meses cortos", () => {
    expect(unMesDespues(new Date("2027-01-31T10:00:00Z")).toISOString()).toBe("2027-02-28T10:00:00.000Z");
    expect(unMesDespues(new Date("2026-12-31T10:00:00Z")).toISOString()).toBe("2027-01-31T10:00:00.000Z");
    expect(finDelPeriodo(null, "pro", hoy).toISOString()).toBe("2027-01-24T15:00:00.000Z");
  });
  it("renovar antes suma el mes al que está corriendo; vencido o en prueba, desde hoy", () => {
    const fin = new Date("2026-12-30T15:00:00Z");
    expect(finDelPeriodo({ status: "active", planId: "pro", currentPeriodEnd: fin }, "pro", hoy).toISOString()).toBe("2027-01-30T15:00:00.000Z");
    expect(finDelPeriodo({ status: "trialing", planId: "pro", currentPeriodEnd: fin }, "pro", hoy).toISOString()).toBe("2027-01-24T15:00:00.000Z");
    expect(finDelPeriodo({ status: "active", planId: "pro", currentPeriodEnd: new Date("2026-12-20T00:00:00Z") }, "pro", hoy).toISOString()).toBe("2027-01-24T15:00:00.000Z");
  });
  it("cambiar de plan convierte lo pagado que queda, por su valor", () => {
    // 15 días de Pro (99.900) valen 4,99 días de Business (299.900): 4 días completos.
    const fin = new Date(hoy.getTime() + 15 * DIA);
    expect(finDelPeriodo({ status: "active", planId: "pro", currentPeriodEnd: fin }, "business", hoy).toISOString()).toBe("2027-01-28T15:00:00.000Z");
  });
});

describe.skipIf(!base)("pagar un plan contra un Postgres real", () => {
  beforeAll(() => { caja.db = base!.db; });
  afterAll(async () => { vi.unstubAllGlobals(); await base?.cerrar(); });
  beforeEach(async () => {
    vi.stubEnv("EPAYCO_P_CUST_ID", CUST);
    vi.stubEnv("EPAYCO_P_KEY", KEY);
    vi.stubEnv("EPAYCO_PUBLIC_KEY", "pub");
    vi.stubEnv("EPAYCO_PRIVATE_KEY", "priv");
    vi.stubGlobal("fetch", ePaycoPorDentro);
    vi.stubEnv("CRON_SECRET", "sec");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.ejemplo.co");
    vi.spyOn(console, "error").mockImplementation(() => {});
    sesion.id = "u1";
    epaycoDice.clear();
    await db().pendingOrder.deleteMany();
    await db().rateLimit.deleteMany();
    await db().user.deleteMany();
    for (const id of ["u1", "u2"]) await db().user.create({ data: { id, email: `${id}@x.co` } });
    await db().subscription.create({ data: { userId: "u1", status: "trialing", planId: "pro", currentPeriodEnd: new Date(Date.now() + 3 * DIA) } });
  });

  it("de la prueba a Business: paga, el aviso activa un mes, y el aviso repetido no lo alarga", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura });
    expect(await aviso({ ref: "ref-1", factura })).toMatchObject({ estado: 200, resultado: "activada" });
    const s = await sub();
    expect(s).toMatchObject({ status: "active", planId: "business", epaycoRef: "ref-1" });
    expect(hasActiveAccess(s).status).toBe("active");
    expect(await aviso({ ref: "ref-1", factura })).toMatchObject({ resultado: "ya_aplicada" });
    expect(await volver("ref-1")).toMatchObject({ resultado: "ya_aplicada" });
    expect((await sub())!.currentPeriodEnd).toEqual(s!.currentPeriodEnd);
  });

  it("si el aviso nunca llega, el plan se activa cuando la persona vuelve de ePayco; el aviso tardío no lo duplica", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura });
    expect(await volver("ref-1")).toMatchObject({ estado: 200, resultado: "activada", pago: { x_amount: "299900" } });
    const fin = (await sub())!.currentPeriodEnd;
    expect(await aviso({ ref: "ref-1", factura })).toMatchObject({ resultado: "ya_aplicada" });
    expect((await sub())!.currentPeriodEnd).toEqual(fin);
  });

  it("el aviso y el regreso a la vez activan una sola vez", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura });
    const r = [await Promise.all([aviso({ ref: "ref-1", factura }), volver("ref-1")])].flat().map((x) => x.resultado).sort();
    expect(r).toEqual(["activada", "ya_aplicada"]);
    expect(diasHasta((await sub())!.currentPeriodEnd!)).toBeLessThanOrEqual(31);
  });

  it("PSE: pendiente no activa; cuando el banco aprueba, sí", async () => {
    const factura = await facturaDe("pro");
    registrar({ ref: "ref-1", factura, monto: 99900, cod: "3" });
    expect(await volver("ref-1")).toMatchObject({ resultado: "pendiente" });
    expect((await sub())!.status).toBe("trialing");
    registrar({ ref: "ref-1", factura, monto: 99900 });
    expect(await aviso({ ref: "ref-1", factura, monto: 99900 })).toMatchObject({ resultado: "activada" });
  });

  it("un rechazo no quita nada, y el reintento aprobado con la misma factura sí activa", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura, cod: "2" });
    expect(await aviso({ ref: "ref-1", factura })).toMatchObject({ resultado: "rechazada" });
    expect((await sub())!.status).toBe("trialing");
    registrar({ ref: "ref-2", factura });
    expect(await aviso({ ref: "ref-2", factura })).toMatchObject({ resultado: "activada" });
  });

  it("si ePayco avisa por GET (los datos en la dirección) también se activa, y una firma falsa no", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura });
    const porGet = async (llave = KEY) => {
      const url = new URL("http://x/api/epayco/confirmation");
      for (const [k, v] of Object.entries(camposDelAviso({ ref: "ref-1", factura }, llave))) url.searchParams.set(k, v);
      return leer(await avisarPorGet(Object.assign(new Request(url), { nextUrl: url }) as never));
    };
    expect((await porGet("otra-llave")).estado).toBe(400);
    expect((await sub())!.status).toBe("trialing");
    expect(await porGet()).toMatchObject({ estado: 200, resultado: "activada" });
  });

  it("un pago en proceso se ve en Suscripción y, si el aviso se pierde, la conciliación activa el plan una sola vez", async () => {
    const factura = await facturaDe("business");
    expect(await enCurso()).toBeNull(); // abrir el pago y cerrarlo no es un pago en camino
    registrar({ ref: "ref-1", factura, cod: "3" });
    expect(await volver("ref-1")).toMatchObject({ resultado: "pendiente" });
    expect(await enCurso()).toMatchObject({ ref: "ref-1", plan: "business", monto: 299900, estado: "en_proceso" });
    sesion.id = "u2";
    expect(await enCurso()).toBeNull(); // cada cuenta ve solo lo suyo
    sesion.id = "u1";

    await envejecer(factura, 5 * DIA);
    expect(await conciliacion()).toEqual({ revisadas: 1, activadas: 0 }); // el banco todavía no responde
    expect((await sub())!.status).toBe("trialing");

    registrar({ ref: "ref-1", factura });
    expect(await conciliacion()).toEqual({ revisadas: 1, activadas: 1 });
    const fin = (await sub())!.currentPeriodEnd;
    expect(await sub()).toMatchObject({ status: "active", planId: "business", epaycoRef: "ref-1" });
    expect(await enCurso()).toBeNull();

    // Ni otra corrida ni el aviso tardío suman otro mes.
    expect(await conciliacion()).toEqual({ revisadas: 0, activadas: 0 });
    expect(await aviso({ ref: "ref-1", factura })).toMatchObject({ resultado: "ya_aplicada" });
    expect((await sub())!.currentPeriodEnd).toEqual(fin);
  });

  it("el rechazo de un intento viejo no tapa otro en proceso; el del intento actual sí lo cierra", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-2", factura, cod: "3" });
    await aviso({ ref: "ref-2", factura });
    registrar({ ref: "ref-1", factura, cod: "2" });
    expect(await aviso({ ref: "ref-1", factura })).toMatchObject({ resultado: "rechazada" });
    expect(await enCurso()).toMatchObject({ ref: "ref-2" });
    registrar({ ref: "ref-2", factura, cod: "9" });
    await aviso({ ref: "ref-2", factura });
    expect(await enCurso()).toBeNull();
    expect((await orden(factura)).status).toBe("rejected");
    // Un intento nuevo con la misma factura vuelve a quedar en proceso.
    registrar({ ref: "ref-3", factura, cod: "3" });
    await aviso({ ref: "ref-3", factura });
    expect(await enCurso()).toMatchObject({ ref: "ref-3", estado: "en_proceso" });
  });

  it("si ePayco cobró otro valor no se activa nada, pero la persona lo ve en revisión y la conciliación no insiste", async () => {
    const factura = await facturaDe("elite");
    registrar({ ref: "ref-1", factura, monto: 99900 });
    expect((await aviso({ ref: "ref-1", factura, monto: 99900 })).estado).toBe(400);
    expect(await enCurso()).toMatchObject({ ref: "ref-1", estado: "en_revision" });
    await envejecer(factura, DIA);
    expect(await conciliacion()).toEqual({ revisadas: 0, activadas: 0 });
    expect((await sub())!.status).toBe("trialing");
  });

  it("la conciliación no acepta un pago hecho en otro comercio con nuestra factura, ni toca órdenes recientes o muy viejas", async () => {
    const reciente = await facturaDe("business");
    registrar({ ref: reciente, factura: reciente });
    expect(await conciliacion()).toEqual({ revisadas: 0, activadas: 0 });
    await envejecer(reciente, 4 * DIA); // sin noticia de ePayco se deja de preguntar a los tres días
    expect(await conciliacion()).toEqual({ revisadas: 0, activadas: 0 });
    await envejecer(reciente, DIA);
    registrar({ ref: reciente, factura: reciente, comercio: "99999" });
    expect(await conciliacion()).toEqual({ revisadas: 1, activadas: 0 });
    expect((await sub())!.status).toBe("trialing");
    expect((await verifyTransaction(reciente)).success).toBe(true); // la consulta sí respondió: fue el comercio lo que no cuadró
  });

  it("no se puede pagar de menos, con otra moneda, con una prueba, en otro comercio ni repitiendo una referencia", async () => {
    const f1 = await facturaDe("elite");
    registrar({ ref: "ref-1", factura: f1, monto: 99900 });
    expect((await aviso({ ref: "ref-1", factura: f1, monto: 99900 })).estado).toBe(400);
    registrar({ ref: "ref-2", factura: f1, monto: 749900, prueba: true });
    expect(await aviso({ ref: "ref-2", factura: f1, monto: 749900 })).toMatchObject({ resultado: "prueba" });
    registrar({ ref: "ref-3", factura: f1, monto: 749900, comercio: "99999" });
    expect((await volver("ref-3")).estado).toBe(404);
    expect((await sub())!.status).toBe("trialing");
    // Una referencia legítima no paga dos órdenes.
    registrar({ ref: "ref-4", factura: f1, monto: 749900 });
    expect(await aviso({ ref: "ref-4", factura: f1, monto: 749900 })).toMatchObject({ resultado: "activada" });
    await db().pendingOrder.create({ data: { ref: "ph-otra", userId: "u1", planType: "elite", amount: 749900 } });
    registrar({ ref: "ref-4", factura: "ph-otra", monto: 749900 });
    expect(await aviso({ ref: "ref-4", factura: "ph-otra", monto: 749900 })).toMatchObject({ resultado: "referencia_usada" });
  });

  it("firma falsa, factura cambiada o ePayco sin responder: no se activa nada", async () => {
    const factura = await facturaDe("business");
    expect((await aviso({ ref: "ref-1", factura })).estado).toBe(503);
    registrar({ ref: "ref-1", factura });
    expect((await aviso({ ref: "ref-1", factura }, "otra-llave")).estado).toBe(400);
    expect((await aviso({ ref: "ref-1", factura: "ph-u2-1" })).estado).toBe(400);
    expect((await sub())!.status).toBe("trialing");
  });

  it("nadie activa su cuenta con el pago de otra persona", async () => {
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura });
    sesion.id = "u2";
    expect((await volver("ref-1")).estado).toBe(404);
    expect(await sub("u2")).toBeNull();
    expect((await sub("u1"))!.status).toBe("trialing");
  });

  it("renovar: antes de los 10 días finales no se vende dos veces; dentro de ellos el mes se suma", async () => {
    await db().subscription.update({ where: { userId: "u1" }, data: { status: "active", planId: "business", currentPeriodEnd: new Date(Date.now() + 20 * DIA) } });
    expect(await comprar("business")).toMatchObject({ estado: 400, error: expect.stringContaining("Podrás renovarlo") });
    await db().subscription.update({ where: { userId: "u1" }, data: { currentPeriodEnd: new Date(Date.now() + 5 * DIA) } });
    const factura = await facturaDe("business");
    registrar({ ref: "ref-1", factura });
    await aviso({ ref: "ref-1", factura });
    const dias = diasHasta((await sub())!.currentPeriodEnd!);
    expect(dias).toBeGreaterThanOrEqual(33);
    expect(dias).toBeLessThanOrEqual(36);
  });
});
