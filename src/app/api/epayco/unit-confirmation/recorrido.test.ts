import { createHash } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * El pago en línea de un residente de punta a punta (portal → aviso de ePayco → cartera), con Postgres de verdad (PGlite). Lo único
 * simulado es ePayco: `epaycoDice` responde lo que ePayco sabe de cada referencia.
 */
const { caja, epaycoDice } = vi.hoisted(() => {
  process.env.DEMO_MODE = "false";
  return { caja: { db: null as unknown }, epaycoDice: new Map<string, Record<string, unknown>>() };
});
vi.mock("@/lib/db", () => ({
  get db() {
    return caja.db;
  },
}));
vi.mock("@/lib/cartera-server", () => ({ requireCartera: async () => ({ userId: "u1", accessStatus: "active" }), ownerHasCarteraPlan: async () => true }));
vi.mock("@/lib/modulos-acceso", () => ({ moduloAbiertoParaPropietario: async () => true }));
vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: async () => {} }));
vi.mock("@/lib/epayco", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/epayco")>()),
  verifyTransaction: async (ref: string) => {
    const data = epaycoDice.get(ref);
    return data ? { success: true, status: "ok", data } : { success: false, status: "error", data: null };
  },
}));

import { SENTENCIAS_ADMIN } from "@/lib/ensure-admin-schema";
import { abrirPostgresDePrueba } from "@/lib/pruebas/postgres-de-prueba";
import { conciliarDesdeRespuesta } from "@/lib/pagos-residentes";
import { encryptSecret } from "@/lib/secret-box";
import { POST as abrirPago } from "@/app/api/portal/pay/route";
import { GET as conciliar } from "@/app/api/cron/reconcile-payments/route";
import * as porRevisar from "@/app/api/cartera/pagos-en-linea/route";
import { POST as avisar } from "./route";

const base = await abrirPostgresDePrueba(SENTENCIAS_ADMIN);
const db = () => caja.db as PrismaClient;

const CUST = "98765";
const P_KEY = "pk_secreta_de_prueba";
const TOKEN = "tok_abcdefghijklmnop1234";
const leer = async (r: Response) => ({ estado: r.status, ...(await r.json()) });

type Tx = { ref: string; factura: string; monto?: string; cod?: string; prueba?: boolean; comercio?: string };
/** ePayco tiene registrada esta transacción: la devuelve al consultar por su referencia. */
const registrar = (t: Tx, claves: string[] = [t.ref]) => {
  const datos = {
    x_ref_payco: t.ref, x_id_invoice: t.factura, x_amount: t.monto ?? "300000", x_currency_code: "COP", x_cod_response: t.cod ?? "1",
    x_test_request: t.prueba ? "TRUE" : "FALSE", x_cust_id_cliente: t.comercio ?? CUST,
  };
  for (const k of claves) epaycoDice.set(k, datos);
  return datos;
};
/** El aviso que ePayco manda al servidor, firmado con la P_KEY que se diga. */
const aviso = async (t: Tx, llave = P_KEY) => {
  const monto = t.monto ?? "300000";
  const f = new FormData();
  const firma = createHash("sha256").update(`${CUST}^${llave}^${t.ref}^T${t.ref}^${monto}^COP`).digest("hex");
  for (const [k, v] of Object.entries({
    x_ref_payco: t.ref, x_transaction_id: `T${t.ref}`, x_amount: monto, x_currency_code: "COP", x_signature: firma, x_cod_response: t.cod ?? "1", x_id_invoice: t.factura,
  })) f.set(k, v);
  return leer(await avisar(new Request("http://x/api/epayco/unit-confirmation", { method: "POST", body: f }) as never));
};
const abrir = async (): Promise<string> => {
  const r = await leer(await abrirPago(new Request("http://x/api/portal/pay", { method: "POST", body: JSON.stringify({ token: TOKEN }) }) as never));
  expect(r.estado, JSON.stringify(r)).toBe(200);
  return (r as unknown as { ref: string }).ref;
};
const correrCron = async () => leer(await conciliar(new Request("http://x", { headers: { authorization: "Bearer sec" } }) as never));
/** El cron solo mira órdenes de más de 20 minutos. */
const envejecer = (minutos: number) => db().unitPaymentOrder.updateMany({ data: { createdAt: new Date(Date.now() - minutos * 60_000) } });
const orden = (ref: string) => db().unitPaymentOrder.findUniqueOrThrow({ where: { ref } });
const pagos = () => db().unitPayment.findMany();
const listar = async () =>
  ((await leer(await porRevisar.GET({ nextUrl: new URL("http://x/?propertyId=p1") } as never))) as unknown as { orders: { id: string; reference: string; canCredit: boolean; reason: string }[] }).orders;
const resolver = async (id: string, action: string) => leer(await porRevisar.POST({ json: async () => ({ id, action }) } as never));

/** Un solo pago de 300.000 en la cartera, aplicado a la cuota, y la orden cerrada. */
async function acreditadoUnaVez(ref: string) {
  const p = await pagos();
  expect(p.map((x) => [x.amount, x.method])).toEqual([[300_000, "online"]]);
  expect(await db().charge.findMany({ select: { paidAmount: true } })).toEqual([{ paidAmount: 300_000 }]);
  expect((await orden(ref)).status).toBe("completed");
}

describe.skipIf(!base)("pago en línea de un residente contra un Postgres real", () => {
  beforeAll(() => {
    caja.db = base!.db;
  });
  afterAll(async () => {
    await base?.cerrar();
  });
  beforeEach(async () => {
    vi.stubEnv("AUTH_SECRET", "secreto-de-prueba-de-auth-para-derivar-la-clave");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.ejemplo.co");
    vi.stubEnv("CRON_SECRET", "sec");
    vi.spyOn(console, "error").mockImplementation(() => {});
    epaycoDice.clear();
    await db().user.deleteMany();
    await db().unitPaymentOrder.deleteMany();
    await db().rateLimit.deleteMany();
    await db().user.create({ data: { id: "u1", email: "u1@x.co", epaycoPublicKey: "pub", epaycoPCustId: CUST, epaycoPKey: encryptSecret(P_KEY), epaycoTest: false } });
    await db().property.create({ data: { id: "p1", userId: "u1", name: "Los Pinos" } as never });
    await db().unit.create({ data: { id: "unidad01", userId: "u1", propertyId: "p1", label: "Apto 101", portalToken: TOKEN } });
    await db().charge.create({ data: { userId: "u1", propertyId: "p1", unitId: "unidad01", concept: "Marzo", amount: 300_000, dueDate: new Date("2026-03-10T12:00:00Z") } });
  });

  it("camino feliz: se acredita una vez aunque el aviso llegue repetido, corra el cron y el residente vuelva a la página", async () => {
    const ref = await abrir();
    const datos = registrar({ ref: "R1", factura: ref }, ["R1", "hashDeRespuesta", ref]);
    expect(await aviso({ ref: "R1", factura: ref })).toMatchObject({ estado: 200, received: true });
    expect(await aviso({ ref: "R1", factura: ref })).toMatchObject({ alreadyProcessed: true });
    await envejecer(30);
    expect(await correrCron()).toMatchObject({ reconciled: 0 });
    expect(await conciliarDesdeRespuesta(datos, "hashDeRespuesta")).toBe("ya_acreditada");
    await acreditadoUnaVez(ref);
  });

  it("si el aviso nunca llega, la página de respuesta lo acredita, y el aviso tardío no lo duplica", async () => {
    const ref = await abrir();
    expect(await conciliarDesdeRespuesta(registrar({ ref: "R1", factura: ref }), "hash")).toBe("acreditada");
    await acreditadoUnaVez(ref);
    expect(await aviso({ ref: "R1", factura: ref })).toMatchObject({ alreadyProcessed: true });
    await acreditadoUnaVez(ref);
  });

  it("PSE en curso: queda pendiente con su referencia y el cron lo acredita cuando el banco aprueba", async () => {
    const ref = await abrir();
    expect(await conciliarDesdeRespuesta(registrar({ ref: "R1", factura: ref, cod: "3" }, ["hash"]), "hash")).toBe("pendiente");
    expect(await orden(ref)).toMatchObject({ status: "pending", respuestaRef: "hash", callbackRef: "R1" });
    registrar({ ref: "R1", factura: ref }, ["hash"]); // el banco aprobó
    await envejecer(30);
    expect(await correrCron()).toMatchObject({ reconciled: 1 });
    await acreditadoUnaVez(ref);
  });

  it("un rechazo y luego un reintento aprobado con la misma factura: se acredita el aprobado", async () => {
    const ref = await abrir();
    registrar({ ref: "R1", factura: ref, cod: "2" });
    await aviso({ ref: "R1", factura: ref, cod: "2" });
    expect((await orden(ref)).status).toBe("rejected");
    registrar({ ref: "R2", factura: ref });
    await aviso({ ref: "R2", factura: ref });
    await acreditadoUnaVez(ref);
    await aviso({ ref: "R1", factura: ref, cod: "2" }); // el rechazo viejo llega tarde
    await acreditadoUnaVez(ref);
  });

  it("P_KEY mal escrita: el pago no se pierde; queda por revisar y, si ePayco lo confirma, el cron lo acredita solo", async () => {
    const ref = await abrir();
    expect((await aviso({ ref: "R1", factura: ref }, "otra_llave")).estado).toBe(400);
    expect(await pagos()).toEqual([]);
    expect(await listar()).toMatchObject([{ reference: "R1", canCredit: true, reason: expect.stringContaining("P_KEY") }]);
    registrar({ ref: "R1", factura: ref });
    await envejecer(30);
    expect(await correrCron()).toMatchObject({ reconciled: 1 });
    await acreditadoUnaVez(ref);
    expect(await listar()).toEqual([]);
  });

  it("ePayco avisa «aprobado» pero no responde la consulta: el administrador lo ve y lo acredita; ningún aviso posterior lo duplica", async () => {
    const ref = await abrir();
    expect((await aviso({ ref: "R1", factura: ref })).estado).toBe(503); // para que ePayco reintente
    const [o] = await listar();
    expect(o).toMatchObject({ reference: "R1", canCredit: true });
    expect(await resolver(o.id, "credit")).toMatchObject({ estado: 200 });
    expect((await resolver(o.id, "credit")).estado).toBe(404); // doble clic
    registrar({ ref: "R1", factura: ref });
    expect(await aviso({ ref: "R1", factura: ref })).toMatchObject({ alreadyProcessed: true });
    await envejecer(30);
    await correrCron();
    await acreditadoUnaVez(ref);
  });

  it("descartar un aviso no abona nada, y si después ePayco confirma el pago sí se acredita", async () => {
    const ref = await abrir();
    await aviso({ ref: "R1", factura: ref });
    await resolver((await listar())[0].id, "dismiss");
    expect(await pagos()).toEqual([]);
    expect(await listar()).toEqual([]);
    registrar({ ref: "R1", factura: ref });
    await aviso({ ref: "R1", factura: ref });
    await acreditadoUnaVez(ref);
  });

  it("una transacción de OTRO comercio con la misma factura no acredita nada (ni por el cron ni por la página)", async () => {
    const ref = await abrir();
    const ajena = registrar({ ref: "R9", factura: ref, comercio: "11111" }, [ref, "hash"]);
    expect(await conciliarDesdeRespuesta(ajena, "hash")).toBe("ajena");
    await envejecer(30);
    expect(await correrCron()).toMatchObject({ checked: 1, reconciled: 0 });
    expect(await pagos()).toEqual([]);
    expect((await orden(ref)).status).toBe("pending");
  });

  it("un aviso firmado de una factura no sirve para pagar otra, y una referencia no acredita dos cobros", async () => {
    const pagada = await abrir();
    const otra = await abrir(); // las dos quedaron abiertas por el saldo completo
    registrar({ ref: "R1", factura: pagada });
    await aviso({ ref: "R1", factura: pagada });
    expect((await aviso({ ref: "R1", factura: otra })).estado).toBe(400);
    expect((await orden(otra)).status).toBe("pending");
    await acreditadoUnaVez(pagada);
  });

  it("pagó dos veces de verdad (dos pestañas): los dos pagos quedan y el segundo es saldo a favor", async () => {
    const [a, b] = [await abrir(), await abrir()];
    registrar({ ref: "R1", factura: a });
    registrar({ ref: "R2", factura: b });
    await aviso({ ref: "R1", factura: a });
    await aviso({ ref: "R2", factura: b });
    expect((await pagos()).map((p) => p.amount)).toEqual([300_000, 300_000]);
    expect(await db().charge.findMany({ select: { paidAmount: true } })).toEqual([{ paidAmount: 300_000 }]);
  });

  it("modo de pruebas: nada se abona; y si se cobró de verdad un pago abierto en pruebas, queda a la vista", async () => {
    await db().user.update({ where: { id: "u1" }, data: { epaycoTest: true } });
    const ref = await abrir();
    registrar({ ref: "R1", factura: ref, prueba: true });
    expect(await aviso({ ref: "R1", factura: ref })).toMatchObject({ test: true });
    expect(await pagos()).toEqual([]);
    expect(await listar()).toEqual([]);
    registrar({ ref: "R2", factura: ref });
    expect(await aviso({ ref: "R2", factura: ref })).toMatchObject({ needsReview: true });
    expect(await listar()).toMatchObject([{ reference: "R2", canCredit: true }]);
    expect(await pagos()).toEqual([]);
  });

  it("un valor distinto al del cobro no se acredita a ciegas: queda por revisar sin botón de acreditar", async () => {
    const ref = await abrir();
    registrar({ ref: "R1", factura: ref, monto: "250000" });
    expect(await aviso({ ref: "R1", factura: ref, monto: "250000" })).toMatchObject({ needsReview: true });
    const [o] = await listar();
    expect(o.canCredit).toBe(false);
    expect((await resolver(o.id, "credit")).estado).toBe(400);
    expect(await pagos()).toEqual([]);
  });

  it("un cobro abandonado no llena la lista de pendientes por revisar", async () => {
    const ref = await abrir();
    await envejecer(73 * 60);
    expect(await correrCron()).toMatchObject({ expired: 1 });
    expect((await orden(ref)).status).toBe("needs_review");
    expect(await listar()).toEqual([]);
  });
});
