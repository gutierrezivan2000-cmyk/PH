import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { NextRequest } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";

/**
 * Recorridos completos de Certificados, Asambleas, Comunicados y PQRS, como los haría un administrador y un residente: las rutas y las
 * páginas REALES sobre un Postgres real (PGlite). Solo se simulan la sesión, la IA y el proveedor de correo.
 *
 * Cada recorrido comprueba también que la otra administración (Beatriz) no ve ni toca nada de la primera (Ana).
 */
const mundo = vi.hoisted(() => ({
  sesion: null as { user: { id: string; email: string; role: string } } | null,
  correos: [] as { to: string; subject: string; html: string; replyTo?: string }[],
  falla: null as { name: string; message: string; statusCode: number } | null,
  ia: { pedidos: [] as { sistema: string; usuario: string }[], respuesta: "" },
}));
vi.mock("@/lib/auth", () => ({ auth: async () => mundo.sesion }));
vi.mock("resend", () => ({
  Resend: class {
    batch = {
      send: async (lote: typeof mundo.correos) => {
        if (mundo.falla) return { data: null, error: mundo.falla };
        mundo.correos.push(...lote);
        return { data: { data: lote.map((_, i) => ({ id: String(i) })) }, error: null };
      },
    };
    emails = { send: async (m: (typeof mundo.correos)[number]) => (mundo.correos.push(m), { data: { id: "1" }, error: null }) };
  },
}));
vi.mock("@/lib/ai-client", () => ({
  generateWithClaude: async (sistema: string, usuario: string) => {
    mundo.ia.pedidos.push({ sistema, usuario });
    return { text: mundo.ia.respuesta, tokensUsed: 0, costUsd: 0 };
  },
}));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "malo.example", "x-forwarded-for": "203.0.113.9" }) }));
vi.mock("next/navigation", () => ({
  notFound: () => { throw new Error("NO_ENCONTRADO"); },
  redirect: (a: string) => { throw new Error(`REDIRIGE ${a}`); },
}));

import { abrirDbReal } from "./db-pglite-pruebas";
import { fechaDeSegundaConvocatoria, terminosDeLaAsamblea } from "./compliance";
import { correoDeConvocatoria, fechaLargaDeIso } from "./convocatoria";
import { fechaEnBogota, sumarDias, sumarDiasHabiles } from "./dias-habiles";

const real = await abrirDbReal();
const db = real?.db as PrismaClient;
// Por el enganche que usa `lib/db.ts` en desarrollo, y no con vi.mock: dos `import()` simultáneos de un módulo simulado devuelven el
// original en vitest, y aquí se prueban justamente peticiones simultáneas. Las rutas se importan dentro de cada prueba, después de esto.
(globalThis as { prisma?: PrismaClient }).prisma = db;

const HOST = "https://abc123.private.blob.vercel-storage.com";
const pedir = (metodo: string, ruta: string, cuerpo?: unknown) => {
  const url = new URL(ruta, "https://app.ejemplo.co");
  return { method: metodo, nextUrl: url, url: url.href, headers: new Headers({ "x-real-ip": "203.0.113.9" }), json: async () => cuerpo } as unknown as NextRequest;
};
const entrar = (u: { id: string; email: string } | null) => { mundo.sesion = u ? { user: { ...u, role: "admin" } } : null; };
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000);
/** Una reunión a las 7 p. m. de Bogotá —medianoche en UTC, el caso que corría los plazos un día— a tantos días de hoy. */
const aLas7pm = (dias: number) => new Date(`${sumarDias(fechaEnBogota(new Date()), dias)}T19:00:00-05:00`);
const pintar = async (p: Promise<React.ReactElement>) => renderToStaticMarkup(await p).replace(/<!-- -->/g, "").replace(/\s+/g, " ");
const cupoUsado = async (userId: string) => (await db.rateLimit.findFirst({ where: { key: { startsWith: `emails:${userId}:` } } }))?.count ?? 0;

let ana: { id: string; email: string };
let beatriz: { id: string; email: string };
let pinos: string;
let robles: string;
const TOKEN_ANA = "tokenDelApto102Pinos01";
const TOKEN_BEATRIZ = "tokenDelApto900Robles1";
const unidad: Record<string, string> = {};

describe.skipIf(!real)("recorrido de los cuatro módulos", () => {
  beforeAll(async () => {
    vi.stubEnv("DEMO_MODE", "false");
    vi.stubEnv("RESEND_API_KEY", "re_prueba");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.ejemplo.co");
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { ensureAdminSchema } = await import("./ensure-admin-schema");
    await ensureAdminSchema();

    const cuenta = async (name: string, email: string) => {
      const u = await db.user.create({ data: { name, email, company: `${name} PH`, role: "admin" } });
      await db.subscription.create({ data: { userId: u.id, planId: "business", status: "active", currentPeriodEnd: hace(-300) } });
      return { id: u.id, email };
    };
    ana = await cuenta("Ana", "ana@admin.co");
    beatriz = await cuenta("Beatriz", "beatriz@admin.co");
    pinos = (await db.property.create({ data: { userId: ana.id, name: "Los Pinos", city: "Bogotá" } })).id;
    robles = (await db.property.create({ data: { userId: beatriz.id, name: "Los Robles" } })).id;
    const crear = async (label: string, extra: object = {}, propertyId = pinos, userId = ana.id) =>
      (unidad[label] = (await db.unit.create({ data: { propertyId, userId, label, ...extra } })).id);
    await crear("Apto 101", { email: "moroso@x.co", residentName: "Mario" });
    await crear("Apto 102", { email: "Rosa@x.co", portalToken: TOKEN_ANA });
    await crear("Apto 103", { email: "ana..mal@x.co" });
    await crear("Apto 104");
    await crear("Apto 900", { email: "ajeno@x.co", portalToken: TOKEN_BEATRIZ }, robles, beatriz.id);
    const cobro = { userId: ana.id, propertyId: pinos, concept: "Administración", type: "admin", amount: 300_000 };
    await db.charge.create({ data: { ...cobro, unitId: unidad["Apto 101"], dueDate: hace(40) } });
    await db.charge.create({ data: { ...cobro, unitId: unidad["Apto 102"], dueDate: hace(20), paidAmount: 300_000 } });
    await db.unitPayment.create({ data: { userId: ana.id, propertyId: pinos, unitId: unidad["Apto 102"], amount: 300_000, receivedAt: hace(21) } });
  }, 120_000);
  afterAll(async () => {
    delete (globalThis as { prisma?: PrismaClient }).prisma;
    await real?.cerrar();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    mundo.correos.length = 0;
    mundo.falla = null;
    entrar(ana);
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "announce:" } } });
  });

  it("CERTIFICADOS: con deuda no sale, al día sale, se verifica por el QR, se revoca y otra cuenta no lo toca", async () => {
    const ruta = await import("@/app/api/certificates/route");
    const { default: Imprimir } = await import("@/app/certificados/[id]/imprimir/page");
    const { default: Verificar } = await import("@/app/verificar/[code]/page");
    const expedir = (b: object) => ruta.POST(pedir("POST", "/api/certificates", { propertyId: pinos, type: "paz_y_salvo", recipientName: "Rosa Díaz", ...b }));

    // Con deuda vencida: no, y tampoco escribiendo la unidad a mano y jurando que está al día.
    const conDeuda = await expedir({ unitId: unidad["Apto 101"] });
    expect(conDeuda.status).toBe(409);
    expect(await conDeuda.json()).toMatchObject({ code: "saldo_pendiente", enMora: 300_000 });
    expect((await expedir({ unitLabel: "apto 101", confirmaAlDia: true })).status).toBe(409);
    // Una unidad sin cobros en Cartera no se da por verificada.
    expect(await (await expedir({ unitId: unidad["Apto 104"] })).json()).toMatchObject({ code: "falta_confirmacion" });
    // Ni con una unidad de otra cuenta.
    expect((await expedir({ unitId: unidad["Apto 900"] })).status).toBe(400);
    expect(await db.certificate.count()).toBe(0);

    const { id } = await (await expedir({ unitId: unidad["Apto 102"], recipientDocument: "1.020.445.118" })).json();
    const cert = (await db.certificate.findUnique({ where: { id } }))!;
    expect(cert.meta).toMatchObject({ verificadoCon: "cartera", vencidoAlEmitir: 0 });

    const papel = await pintar(Imprimir({ params: Promise.resolve({ id }) }));
    expect(papel).toContain("A PAZ Y SALVO");
    expect(papel).toContain("vencidas a la fecha de expedición");
    expect(papel).toContain("no cubre las obligaciones que se causen después");
    expect(papel).toContain(`https://app.ejemplo.co/verificar/${cert.verifyCode}`); // no la cabecera Host
    expect(papel).toContain("<svg");

    entrar(null); // quien escanea no tiene cuenta
    const publico = await pintar(Verificar({ params: Promise.resolve({ code: cert.verifyCode }) }));
    expect(publico).toContain("Documento auténtico y vigente");
    expect(publico).toContain("Apto 102");
    expect(publico).not.toContain("1.020.445.118");

    entrar(beatriz);
    expect((await (await ruta.GET(pedir("GET", `/api/certificates?propertyId=${pinos}`))).json()).certificates).toEqual([]);
    await expect(pintar(Imprimir({ params: Promise.resolve({ id }) }))).rejects.toThrow("NO_ENCONTRADO");
    const revocar = (reason?: string) => ruta.PATCH(pedir("PATCH", "/api/certificates", { id, action: "revoke", reason }));
    expect((await revocar("No es mío pero lo intento")).status).toBe(404);

    entrar(ana);
    expect((await revocar("corto")).status).toBe(400);
    expect((await revocar("Se expidió a la persona equivocada")).status).toBe(200);
    expect((await revocar("Otro motivo que no debe pisar el primero")).status).toBe(200);
    expect((await db.certificate.findUnique({ where: { id } }))!.meta).toMatchObject({ revocacion: { motivo: "Se expidió a la persona equivocada" } });
    expect(await pintar(Verificar({ params: Promise.resolve({ code: cert.verifyCode }) }))).toContain("Documento REVOCADO");
    expect(await pintar(Imprimir({ params: Promise.resolve({ id }) }))).toContain("DOCUMENTO REVOCADO");
  }, 60_000);

  it("ASAMBLEAS: convocar, imprimir, enviar una sola vez, reenviar sin mover la fecha, términos en la Bitácora y acta", async () => {
    const ruta = await import("@/app/api/assemblies/route");
    const comunicados = await import("@/app/api/announcements/route");
    const calendario = await import("@/app/api/calendar/route");
    const { default: Convocatoria } = await import("@/app/asambleas/[id]/convocatoria/page");
    const crear = (b: object) => ruta.POST(pedir("POST", "/api/assemblies", { propertyId: pinos, type: "ordinaria", modality: "presencial", location: "Salón social", agenda: ["Quórum", "Presupuesto"], ...b }));
    const marcar = (id: string, action: string) => ruta.PATCH(pedir("PATCH", "/api/assemblies", { id, action }));

    const fecha = aLas7pm(20);
    const creada = await (await crear({ date: fecha.toISOString() })).json();
    expect(creada).toMatchObject({ ok: true, daysNotice: 20, antelacion: { nivel: "cumple" } });
    const a = (await db.assembly.findUnique({ where: { id: creada.id } }))!;

    const dia = fechaEnBogota(fecha);
    const papel = await pintar(Convocatoria({ params: Promise.resolve({ id: a.id }) }));
    expect(papel).toContain(fechaLargaDeIso(dia));
    expect(papel).toMatch(/7:00\sp\.\sm\./);
    expect(papel).toContain(fechaLargaDeIso(fechaDeSegundaConvocatoria(dia)));
    expect(papel).toContain("relación de los propietarios que adeudan");
    expect(papel).not.toMatch(/votación electrónica/i);

    // Doble clic en «Enviar convocatoria»: dos peticiones a la vez, un solo correo por persona.
    const { asunto, contenido } = correoDeConvocatoria({ ...a, agenda: a.agenda as string[] });
    const envio = () => comunicados.POST(pedir("POST", "/api/announcements", { propertyId: pinos, subject: asunto, content: contenido }));
    const estados = (await Promise.all([envio(), envio()])).map((r) => r.status).sort();
    expect(estados).toEqual([201, 409]);
    expect(mundo.correos.map((m) => m.to).sort()).toEqual(["moroso@x.co", "rosa@x.co"]);
    expect((await marcar(a.id, "mark_convoked")).status).toBe(200);
    const primera = (await db.assembly.findUnique({ where: { id: a.id } }))!.convokedAt!;
    await new Promise((r) => setTimeout(r, 5));
    await marcar(a.id, "mark_convoked");
    expect((await db.assembly.findUnique({ where: { id: a.id } }))!.convokedAt).toEqual(primera);

    // Todavía no hay acta que publicar.
    expect((await marcar(a.id, "acta_ready")).status).toBe(409);
    const items = async () => (await (await calendario.GET()).json()).items as { key: string; dueDate: string; status: string }[];
    expect((await items()).find((i) => i.key === `asamblea-conv-${a.id}`)).toMatchObject({ dueDate: sumarDias(dia, -16), status: "done" });

    // Una que ya se hizo: 20 días hábiles para el acta, 2 meses para impugnar.
    const pasada = await (await crear({ date: aLas7pm(-10).toISOString() })).json();
    const t = terminosDeLaAsamblea(aLas7pm(-10));
    expect((await items()).find((i) => i.key === `asamblea-acta-${pasada.id}`)).toMatchObject({ dueDate: t.acta, status: "pending" });
    expect((await items()).find((i) => i.key === `asamblea-impug-${pasada.id}`)).toMatchObject({ dueDate: t.impugnacion });
    expect((await marcar(pasada.id, "acta_ready")).status).toBe(200);
    expect((await items()).find((i) => i.key === `asamblea-acta-${pasada.id}`)).toMatchObject({ status: "done" });
    expect((await marcar(pasada.id, "cancel")).status).toBe(409);

    // Cancelar la saca de la Bitácora y el papel lo dice; restaurar la devuelve sin perder la fecha de envío.
    await marcar(a.id, "cancel");
    expect((await items()).some((i) => i.key.endsWith(a.id))).toBe(false);
    expect(await pintar(Convocatoria({ params: Promise.resolve({ id: a.id }) }))).toContain("ASAMBLEA CANCELADA");
    await marcar(a.id, "restore");
    expect(await db.assembly.findUnique({ where: { id: a.id } })).toMatchObject({ status: "convocada", convokedAt: primera });

    entrar(beatriz);
    expect((await marcar(a.id, "cancel")).status).toBe(404);
    expect((await crear({ date: fecha.toISOString() })).status).toBe(404);
    expect((await (await ruta.GET(pedir("GET", `/api/assemblies?propertyId=${pinos}`))).json()).assemblies).toEqual([]);
    await expect(pintar(Convocatoria({ params: Promise.resolve({ id: a.id }) }))).rejects.toThrow("NO_ENCONTRADO");
  }, 60_000);

  it("COMUNICADOS: la IA redacta, sale una vez, se ve en el portal; proveedor caído y cupo agotado no dejan basura", async () => {
    const ruta = await import("@/app/api/announcements/route");
    const borrador = await import("@/app/api/announcements/draft/route");
    const { default: Portal } = await import("@/app/u/[token]/page");
    mundo.ia.respuesta = "ASUNTO: Corte de agua el martes\n\nEstimados residentes:\n\nEl martes no habrá agua.\n\nLa Administración";
    const texto = await (await borrador.POST(pedir("POST", "/api/announcements/draft", { propertyName: "Los Pinos", brief: "corte de agua el martes" }))).json();
    expect(texto).toMatchObject({ subject: "Corte de agua el martes", content: expect.stringContaining("no habrá agua") });
    const enviar = (b: object = {}) => ruta.POST(pedir("POST", "/api/announcements", { propertyId: pinos, ...texto, ...b }));
    const cuantos = () => db.announcement.count({ where: { propertyId: pinos, subject: texto.subject } });
    const antes = await cupoUsado(ana.id);

    // El proveedor está caído: error claro, sin registro, con el cupo intacto y sin bloquear el reintento.
    mundo.falla = { name: "daily_quota_exceeded", message: "límite", statusCode: 429 };
    expect((await enviar()).status).toBe(502);
    expect(await cuantos()).toBe(0);
    expect(await cupoUsado(ana.id)).toBe(antes);
    mundo.falla = null;

    const [r1, r2] = await Promise.all([enviar(), enviar()]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
    const bueno = await (r1.status === 201 ? r1 : r2).json();
    // Rosa y Mario; el correo mal escrito no tumbó el lote y se avisa, igual que la unidad sin correo.
    expect(bueno).toMatchObject({ sent: 2, sinSalir: ["ana..mal@x.co"], sinCorreo: 1 });
    expect(mundo.correos).toHaveLength(2);
    expect(mundo.correos.every((m) => m.replyTo === ana.email && typeof m.to === "string")).toBe(true);
    expect(await cuantos()).toBe(1);
    expect(await cupoUsado(ana.id)).toBe(antes + 2);

    // Lo ve el residente de Los Pinos y no el de Los Robles; uno a medio enviar no aparece.
    await db.announcement.create({ data: { userId: ana.id, propertyId: pinos, subject: "A medias", content: "x", status: "sending" } });
    const portal = await pintar(Portal({ params: Promise.resolve({ token: TOKEN_ANA }) }));
    expect(portal).toContain("Corte de agua el martes");
    expect(portal).not.toContain("A medias");
    expect(await pintar(Portal({ params: Promise.resolve({ token: TOKEN_BEATRIZ }) }))).not.toContain("Corte de agua");

    // Cupo agotado: 403 con el motivo, nada sale y nada queda.
    await db.rateLimit.updateMany({ where: { key: { startsWith: `emails:${ana.id}:` } }, data: { count: 2_999 } });
    mundo.correos.length = 0;
    await db.rateLimit.deleteMany({ where: { key: { startsWith: "announce:" } } });
    const sinCupo = await enviar({ subject: "Otro aviso" });
    expect(sinCupo.status).toBe(403);
    expect(await sinCupo.json()).toMatchObject({ code: "email_quota", error: expect.stringContaining("2999/3000") });
    expect(mundo.correos).toEqual([]);
    expect(await db.announcement.count({ where: { subject: "Otro aviso" } })).toBe(0);
    await db.rateLimit.updateMany({ where: { key: { startsWith: `emails:${ana.id}:` } }, data: { count: antes + 2 } });

    // Otra cuenta no puede escribirles a los residentes de Ana.
    entrar(beatriz);
    expect((await enviar()).status).toBe(404);
    expect(mundo.correos).toEqual([]);
  }, 60_000);

  it("PQRS: el residente radica, el administrador se entera, responde una vez y el residente la lee en su portal", async () => {
    const portal = await import("@/app/api/portal/pqrs/route");
    const bandeja = await import("@/app/api/pqrs/route");
    const cuerpo = { token: TOKEN_ANA, type: "reclamo", subject: "Humedad en el techo", message: "Hay una gotera.", residentName: "Rosa", residentContact: "rosa@x.co / 300 123 4567" };
    const radicar = (b: object = {}) => portal.POST(pedir("POST", "/api/portal/pqrs", { ...cuerpo, ...b }));
    entrar(null);

    const primera = await radicar();
    expect(primera.status).toBe(201);
    const { code } = await primera.json();
    expect(await (await radicar()).json()).toMatchObject({ code, repetida: true }); // doble toque: el mismo radicado
    expect(await db.pqrs.count()).toBe(1);
    expect((await radicar({ token: "tokenQueNoExiste000000" })).status).toBe(404);
    expect((await radicar({ message: " " })).status).toBe(400);

    // Aviso al administrador: unidad y asunto, sin el mensaje ni el contacto del residente.
    expect(mundo.correos.map((m) => m.to)).toEqual([ana.email]);
    expect(mundo.correos[0].subject).toContain("Apto 102");
    expect(mundo.correos[0].html).toContain("https://app.ejemplo.co/dashboard/pqrs");
    expect(mundo.correos[0].html).not.toMatch(/gotera|300 123/);

    entrar(beatriz);
    expect((await (await bandeja.GET(pedir("GET", "/api/pqrs"))).json()).pqrs).toEqual([]);
    entrar(ana);
    // Una vieja sin responder: va de primera y marcada como vencida.
    const vieja = await db.pqrs.create({ data: { userId: ana.id, propertyId: pinos, code: "PQR-VIEJA1", subject: "Vieja", createdAt: hace(60), messages: { create: { content: "x" } } } });
    const lista = await (await bandeja.GET(pedir("GET", "/api/pqrs"))).json();
    expect(lista.pqrs.map((q: { code: string }) => q.code)).toEqual(["PQR-VIEJA1", code]);
    expect(lista.pqrs[0].plazo.estado).toBe("vencida");
    expect(lista.pqrs[1].plazo).toMatchObject({ vence: sumarDiasHabiles(fechaEnBogota(new Date()), 15), diasHabiles: 15, estado: "a_tiempo" });
    expect(lista.counts).toEqual({ radicado: 2 });

    const id = lista.pqrs[1].id;
    const actuar = (b: object) => bandeja.PATCH(pedir("PATCH", "/api/pqrs", { id, ...b }));
    mundo.correos.length = 0;
    const usado = await cupoUsado(ana.id);
    const dobles = await Promise.all([actuar({ reply: "Vamos el lunes.", notify: true }), actuar({ reply: "Vamos el lunes.", notify: true })]);
    const cuerpos = await Promise.all(dobles.map((r) => r.json()));
    expect(cuerpos.filter((c) => c.notified)).toHaveLength(1);
    expect(cuerpos.filter((c) => c.repetida)).toHaveLength(1);
    expect(mundo.correos.map((m) => m.to)).toEqual(["rosa@x.co"]);
    expect(mundo.correos[0].html).toContain("Vamos el lunes.");
    expect(await cupoUsado(ana.id)).toBe(usado + 1);
    expect(await db.pqrsMessage.count({ where: { pqrsId: id, fromAdmin: true } })).toBe(1);
    expect((await db.pqrs.findUnique({ where: { id } }))!.status).toBe("en_proceso");

    // Si el correo falla, la respuesta queda igual y se dice; el cupo se devuelve.
    mundo.falla = { name: "daily_quota_exceeded", message: "límite", statusCode: 429 };
    expect(await (await actuar({ reply: "Ya quedó.", notify: true, status: "resuelto" })).json()).toMatchObject({ ok: true, notified: false, motivoSinAviso: expect.stringContaining("portal") });
    mundo.falla = null;
    expect(await cupoUsado(ana.id)).toBe(usado + 1);
    // Agregar algo a una resuelta no la reabre; cerrada, hay que reabrirla.
    await actuar({ reply: "Una nota más." });
    expect((await db.pqrs.findUnique({ where: { id } }))!.status).toBe("resuelto");
    await actuar({ status: "cerrado" });
    expect((await actuar({ reply: "¿Hola?" })).status).toBe(409);
    expect((await (await bandeja.GET(pedir("GET", "/api/pqrs?status=cerrado"))).json()).pqrs[0].plazo).toBeNull();

    entrar(beatriz);
    expect((await actuar({ reply: "No soy de aquí" })).status).toBe(404);
    entrar(null);
    const suyas = (await (await portal.GET(pedir("GET", `/api/portal/pqrs?token=${TOKEN_ANA}`))).json()).pqrs;
    expect(suyas).toHaveLength(1);
    expect(suyas[0].messages.map((m: { content: string }) => m.content)).toEqual(["Hay una gotera.", "Vamos el lunes.", "Ya quedó.", "Una nota más."]);
    expect(JSON.stringify(suyas)).not.toContain(ana.id);
    expect((await (await portal.GET(pedir("GET", `/api/portal/pqrs?token=${TOKEN_BEATRIZ}`))).json()).pqrs).toEqual([]);
    void vieja;
  }, 60_000);

  it("ASISTENTE DEL REGLAMENTO: encuentra lo que está al final, no afirma que no existe y no mezcla copropiedades", async () => {
    const ruta = await import("@/app/api/portal/assistant/route");
    const relleno = Array.from({ length: 170 }, (_, i) => `ARTÍCULO ${i + 1}. ${"Los propietarios contribuirán según su coeficiente. ".repeat(25)}`).join("\n");
    await db.propertyDocument.create({ data: { propertyId: pinos, type: "reglamento_interno", name: "reglamento.pdf", url: `${HOST}/subidas/${ana.id}/r.pdf`, extractedText: `${relleno}\nARTÍCULO 171. MASCOTAS. Máximo dos perros por unidad.` } });
    mundo.ia.respuesta = "Sí, hasta dos perros (artículo 171).";
    mundo.ia.pedidos.length = 0;
    entrar(null);
    const preguntar = (token: string) => ruta.POST(pedir("POST", "/api/portal/assistant", { token, question: "¿Puedo tener una mascota?" }));
    expect(await (await preguntar(TOKEN_ANA)).json()).toEqual({ answer: "Sí, hasta dos perros (artículo 171)." });
    expect(mundo.ia.pedidos[0].sistema).toContain("Máximo dos perros");
    expect(mundo.ia.pedidos[0].sistema).toContain("NO digas que el reglamento no lo menciona");
    expect(mundo.ia.pedidos[0].sistema.length).toBeLessThan(50_000);
    // La otra copropiedad no tiene reglamento: lo dice y no gasta IA.
    expect(await (await preguntar(TOKEN_BEATRIZ)).json()).toMatchObject({ noDocs: true });
    expect(mundo.ia.pedidos).toHaveLength(1);
  }, 60_000);

  it("PORTAL: una unidad sin cobros no aparece «Al día», y un enlace inventado no abre nada", async () => {
    const { default: Portal, metadata } = await import("@/app/u/[token]/page");
    const robles900 = await pintar(Portal({ params: Promise.resolve({ token: TOKEN_BEATRIZ }) }));
    expect(robles900).toContain("todavía no tiene cobros ni pagos registrados");
    expect(robles900).not.toContain("No tienes saldos pendientes");
    expect(await pintar(Portal({ params: Promise.resolve({ token: "tokenQueNoExiste000000" }) }))).toContain("Enlace no válido");
    expect(metadata.robots).toEqual({ index: false, follow: false });
  });
});
