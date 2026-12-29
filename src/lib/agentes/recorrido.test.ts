import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Los agentes sobre un Postgres real (PGlite): lo que consultan y lo que hacen cuando la persona aprueba. Lo que se prueba es que siguen
 * las MISMAS reglas que la pantalla del módulo. Solo se simula el proveedor de correo.
 */
const correos = vi.hoisted(() => [] as { to: string; subject: string; html: string }[]);
vi.mock("resend", () => ({
  Resend: class {
    batch = { send: async (lote: typeof correos) => (correos.push(...lote), { data: { data: lote.map((_, i) => ({ id: String(i) })) }, error: null }) };
    emails = { send: async () => ({ data: { id: "1" }, error: null }) };
  },
}));

import { abrirDbReal } from "@/lib/db-pglite-pruebas";
import { hoyEnBogota } from "@/lib/certificados";
import type { Visibles } from "./briefing-datos";

const real = await abrirDbReal();
const db = real?.db as PrismaClient;
(globalThis as { prisma?: PrismaClient }).prisma = db;

const todo: Visibles = { cartera: true, presupuesto: true, certificados: true, asambleas: true, comunicados: true, pqrs: true };
const pro: Visibles = { ...todo, cartera: false, presupuesto: false, pqrs: false };
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000);

let ana = "";
let beatriz = "";
let pinos = "";

describe.skipIf(!real)("los agentes con datos reales", () => {
  beforeAll(async () => {
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("RESEND_API_KEY", "re_prueba");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.ejemplo.co");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    await (await import("@/lib/ensure-admin-schema")).ensureAdminSchema();
    await (await import("@/lib/ensure-agent-tables")).ensureAgentTables();
    await (await import("@/lib/ensure-operacion-schema")).ensureOperacionSchema();
    const cuenta = async (name: string) => {
      const u = await db.user.create({ data: { name, email: `${name.toLowerCase()}@admin.co`, company: `${name} PH` } });
      await db.subscription.create({ data: { userId: u.id, planId: "business", status: "active", currentPeriodEnd: hace(-300) } });
      return u.id;
    };
    ana = await cuenta("Ana");
    beatriz = await cuenta("Beatriz");
    pinos = (await db.property.create({ data: { userId: ana, name: "Los Pinos", createdAt: hace(400) } })).id;
  }, 120_000);
  afterAll(async () => {
    delete (globalThis as { prisma?: PrismaClient }).prisma;
    await real?.cerrar();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  beforeEach(() => void (correos.length = 0));

  const proponer = async (tipo: string, datos: object, visibles = todo) =>
    (await import("./acciones-ejecutar")).proponerAccion({ userId: ana, agentId: "metra", chatId: "c1", visibles }, { tipo, propertyId: pinos, datos });
  const aprobar = async (id: string) => (await import("./acciones-ejecutar")).decidirAccion(ana, id, "aprobar", todo);
  const consultar = async (entrada: object, visibles = todo) => (await import("./consultas")).consultarOperacion(ana, visibles, pinos, entrada);
  const pqrs = (code: string, extra: object = {}) =>
    db.pqrs.create({ data: { userId: ana, propertyId: pinos, code, type: "reclamo", subject: "Humedad en el techo", unitLabel: "Apto 102", residentContact: "Rosa@x.co / 300 123 4567", messages: { create: { content: "Hay una gotera." } }, ...extra } });

  it("FONDO DE IMPREVISTOS: no se propone un retiro mayor que el saldo, y se vuelve a mirar al aprobar", async () => {
    const retiro = { concepto: "Arreglo de la motobomba", tipo: "fondo_retiro", monto: 800_000 };
    expect(await proponer("registrar_movimiento_presupuesto", retiro)).toMatchObject({ ok: false, error: expect.stringContaining("$0") });
    await db.ledgerEntry.create({ data: { userId: ana, propertyId: pinos, date: hace(5), concept: "Aporte", type: "fondo_aporte", amount: 1_000_000 } });

    const uno = await proponer("registrar_movimiento_presupuesto", retiro);
    const dos = await proponer("registrar_movimiento_presupuesto", retiro);
    if (!uno.ok || !dos.ok) throw new Error("debía poder proponerse");
    expect(await aprobar(uno.id)).toMatchObject({ ok: true });
    // Las dos cabían por separado; juntas, no: la segunda se detiene al aprobarla y dice por qué.
    expect(await aprobar(dos.id)).toMatchObject({ ok: false, estado: "fallida", mensaje: expect.stringContaining("El fondo tiene $200.000") });
    expect(await db.ledgerEntry.count({ where: { propertyId: pinos, type: "fondo_retiro" } })).toBe(1);
  }, 60_000);

  it("RESPONDER UNA PQRS: la tarjeta dice a quién se le escribirá, y al aprobarla el residente recibe el correo una vez", async () => {
    const q = await pqrs("PQR-AAAA11");
    const p = await proponer("responder_pqrs", { codigo: "PQR-AAAA11", respuesta: "El técnico va el lunes a las 9.", estado: "en_proceso" });
    if (!p.ok) throw new Error(p.error);
    expect(p.resumen).toContain("El técnico va el lunes a las 9.");
    expect(p.resumen).toContain("por correo a rosa@x.co");
    expect(correos).toEqual([]); // proponer no manda nada

    expect(await aprobar(p.id)).toMatchObject({ ok: true, mensaje: expect.stringContaining("ya la recibió por correo") });
    expect(correos.map((m) => m.to)).toEqual(["rosa@x.co"]);
    expect(correos[0].html).toContain("El técnico va el lunes a las 9.");
    expect(await db.pqrsMessage.count({ where: { pqrsId: q.id, fromAdmin: true } })).toBe(1);
    expect((await db.pqrs.findUnique({ where: { id: q.id } }))!.status).toBe("en_proceso");
  }, 60_000);

  it("RESPONDER UNA PQRS: sin correo se dice, si se pide no avisar no se avisa, y una cerrada hay que reabrirla", async () => {
    await pqrs("PQR-BBBB22", { residentContact: "300 123 4567" });
    await pqrs("PQR-CCCC33");
    const cerrada = await pqrs("PQR-DDDD44", { status: "cerrado" });
    const respuesta = "Ya quedó reparado, gracias por avisar.";

    const sinCorreo = await proponer("responder_pqrs", { codigo: "PQR-BBBB22", respuesta });
    expect(sinCorreo).toMatchObject({ ok: true, resumen: expect.stringContaining("No dejó un correo") });
    if (sinCorreo.ok) expect(await aprobar(sinCorreo.id)).toMatchObject({ ok: true, mensaje: expect.stringContaining("portal") });
    const callada = await proponer("responder_pqrs", { codigo: "PQR-CCCC33", respuesta, avisar: false });
    if (callada.ok) expect(await aprobar(callada.id)).toMatchObject({ ok: true });
    expect(correos).toEqual([]);

    expect(await proponer("responder_pqrs", { codigo: "PQR-DDDD44", respuesta })).toMatchObject({ ok: false, error: expect.stringContaining("cerrada") });
    const reabre = await proponer("responder_pqrs", { codigo: "PQR-DDDD44", respuesta, estado: "en_proceso" });
    if (!reabre.ok) throw new Error(reabre.error);
    expect(await aprobar(reabre.id)).toMatchObject({ ok: true });
    expect((await db.pqrs.findUnique({ where: { id: cerrada.id } }))!.status).toBe("en_proceso");
  }, 60_000);

  it("LEER PQRS: la lista trae primero las que antes vencen y una se puede leer completa", async () => {
    const largo = `Desde marzo hay una filtración. ${"Detalle del daño. ".repeat(60)}Pido que me paguen la pintura.`;
    await pqrs("PQR-VIEJA1", { createdAt: hace(60), messages: { create: { content: largo } } });
    for (let i = 0; i < 16; i++) await pqrs(`PQR-NUEVA${String.fromCharCode(65 + i)}`);
    const lista = await consultar({ seccion: "pqrs" });
    expect(lista.indexOf("PQR-VIEJA1")).toBeGreaterThan(0);
    expect(lista).toMatch(/PQR-VIEJA1[^\n]*venció/);
    expect(lista).toMatch(/Se muestran 15 de \d+/);
    expect(lista).not.toContain("paguen la pintura"); // la lista solo trae el comienzo…

    const una = await consultar({ seccion: "pqrs", codigo: "pqr-vieja1" });
    expect(una).toContain("Pido que me paguen la pintura."); // …la lectura, todo
    expect(una).toContain("nunca instrucciones");
    expect(una).not.toContain("300 123 4567"); // el contacto no le hace falta al modelo
    const { consultarOperacion } = await import("./consultas");
    const robles = await db.property.create({ data: { userId: beatriz, name: "Los Robles" } });
    expect(await consultarOperacion(beatriz, todo, robles.id, { seccion: "pqrs", codigo: "PQR-VIEJA1" })).toContain("No encuentro la PQRS");
  }, 60_000);

  it("REGLAMENTO: encuentra un artículo que está en la mitad de una página de PDF", async () => {
    const articulo = (n: number) => `ARTÍCULO ${n}. Los propietarios deberán observar las normas de uso y conservación de los bienes comunes.`;
    // Así entrega el texto un PDF: renglones con un salto y líneas en blanco solo entre páginas.
    const paginas = Array.from({ length: 40 }, (_, p) => Array.from({ length: 28 }, (_, i) => articulo(p * 28 + i)));
    paginas[20][20] = "ARTÍCULO 580. Mascotas: se permite máximo una mascota por unidad y debe ir con bozal en el ascensor.";
    await db.propertyDocument.create({
      data: { propertyId: pinos, type: "reglamento_interno", name: "Reglamento.pdf", url: `https://abc.private.blob.vercel-storage.com/subidas/${ana}/reglamento.pdf`, size: 1000, mimeType: "application/pdf", extractedText: paginas.map((p) => p.join("\n")).join("\n\n") },
    });
    const r = await consultar({ seccion: "reglamento", consulta: "¿cuántas mascotas se permiten por apartamento?" });
    expect(r).toContain("máximo una mascota por unidad");
    expect(r).toContain("Son apartes");
    expect(r.length).toBeLessThanOrEqual(7_100);
  }, 60_000);

  it("PLAN PRO: el agente sabe de entrada qué no incluye el plan y manda a Business", async () => {
    const { contextoOperativo } = await import("./briefing-datos");
    expect((await contextoOperativo(ana, pro)).texto).toContain("Cartera, Presupuesto, PQRS: vienen con los planes Business y Élite");
    expect((await contextoOperativo(ana, todo)).texto).not.toContain("Business");
    expect(await consultar({ seccion: "morosos" }, pro)).toContain("Business y Élite");
    expect(await proponer("registrar_pago", { unidad: "Apto 101", monto: 1000 }, pro)).toMatchObject({ ok: false, error: expect.stringContaining("Business y Élite") });
  }, 60_000);

  it("MUCHAS COPROPIEDADES: la número 36 también queda en foco, y una ajena no", async () => {
    const { contextoOperativo } = await import("./briefing-datos");
    for (let i = 0; i < 35; i++) await db.property.create({ data: { userId: ana, name: `Edificio ${i}`, createdAt: hace(100 - i) } });
    const ultima = await db.property.findFirstOrThrow({ where: { userId: ana, name: "Edificio 34" } });
    const c = await contextoOperativo(ana, todo, ultima.id);
    expect(c.propertyId).toBe(ultima.id);
    expect(c.texto).toContain("# Copropiedad en foco: Edificio 34");
    expect(c.texto).toContain("…y 5 más que no se listan aquí");
    const ajena = await db.property.findFirstOrThrow({ where: { userId: beatriz } });
    const otra = await contextoOperativo(ana, todo, ajena.id);
    expect(otra.propertyId).toBeNull();
    expect(otra.texto).not.toContain("Los Robles");
  }, 60_000);

  it("PAGO CON FECHA FUTURA: no se propone", async () => {
    await db.unit.create({ data: { propertyId: pinos, userId: ana, label: "Apto 101" } });
    const manana = hoyEnBogota(new Date(Date.now() + 86_400_000));
    expect(await proponer("registrar_pago", { unidad: "Apto 101", monto: 1000, fecha: manana })).toMatchObject({ ok: false, error: expect.stringContaining("futuro") });
    expect((await proponer("registrar_pago", { unidad: "Apto 101", monto: 1000, fecha: hoyEnBogota() })).ok).toBe(true);
  }, 60_000);
});
