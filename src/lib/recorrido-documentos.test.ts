/**
 * Bitácora, Historial y Soporte sobre un Postgres real (PGlite) y con las rutas reales: lo que se genera en un módulo se refleja donde
 * debe, se llega a cualquier documento por viejo que sea, y una cuenta no ve nada de la otra.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import type { PrismaClient } from "@/generated/prisma/client";

const mundo = vi.hoisted(() => ({ sesion: null as { user: { id: string; email: string } } | null }));
vi.mock("@/lib/auth", () => ({ auth: async () => mundo.sesion }));

import { abrirDbReal } from "./db-pglite-pruebas";
import { fechaEnBogota } from "./dias-habiles";

const real = await abrirDbReal();
const db = real?.db as PrismaClient;
(globalThis as { prisma?: PrismaClient }).prisma = db;

const pedir = (metodo: string, ruta: string, cuerpo?: unknown) => {
  const url = new URL(ruta, "https://app.ejemplo.co");
  return { method: metodo, nextUrl: url, url: url.href, headers: new Headers(), json: async () => cuerpo } as unknown as NextRequest;
};
const BLOB = "https://a.private.blob.vercel-storage.com/generations/x";
const INFORME = { informeHtml: `${BLOB}/informe.html` };
const ACTA = { actaHtml: `${BLOB}/acta.html` };

let ana: { id: string; email: string };
let beatriz: { id: string; email: string };
let rio: string;
let pinos: string;
let robles: string;
const [ANIO, MES] = fechaEnBogota(new Date()).split("-").map(Number);
const ANTERIOR = MES === 1 ? { year: ANIO - 1, month: 12 } : { year: ANIO, month: MES - 1 };
const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000);

describe.skipIf(!real)("documentos, bitácora y soporte de punta a punta", () => {
  beforeAll(async () => {
    vi.stubEnv("DEMO_MODE", "false");
    vi.spyOn(console, "log").mockImplementation(() => {});
    const { ensureAdminSchema } = await import("./ensure-admin-schema");
    const { ensureMeetingsSchema } = await import("./ensure-meetings-schema");
    await ensureAdminSchema();
    await ensureMeetingsSchema();
    const cuenta = async (name: string, email: string) => ({ id: (await db.user.create({ data: { name, email } })).id, email });
    ana = await cuenta("Ana", "ana@admin.co");
    beatriz = await cuenta("Beatriz", "beatriz@admin.co");
    const propiedad = async (userId: string, name: string, createdAt = hace(400)) => (await db.property.create({ data: { userId, name, createdAt } })).id;
    rio = await propiedad(ana.id, "Torres del Río");
    pinos = await propiedad(ana.id, "Los Pinos");
    robles = await propiedad(beatriz.id, "Los Robles");
  }, 120_000);
  afterAll(async () => {
    delete (globalThis as { prisma?: PrismaClient }).prisma;
    await real?.cerrar();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });
  beforeEach(async () => {
    mundo.sesion = { user: ana };
    await db.generation.deleteMany();
    await db.complianceRecord.deleteMany();
  });

  const generar = (over: object = {}) =>
    db.generation.create({ data: { userId: ana.id, propertyId: rio, type: "custom", status: "completed", year: ANIO, month: MES, inputFiles: [], outputFiles: INFORME, ...over } });

  describe("Bitácora: el informe del mes", () => {
    type Item = { key: string; propertyId: string; status: string; category: string; source: string; title: string; dueDate: string };
    const informes = async (propertyId = rio) => {
      const { GET } = await import("@/app/api/calendar/route");
      const { items } = (await (await GET()).json()) as { items: Item[] };
      return Object.fromEntries(items.filter((i) => i.category === "informe" && i.propertyId === propertyId).map((i) => [i.key, i.status]));
    };
    const DEL_MES = `informe-${ANIO}-${MES}`;
    const DEL_ANTERIOR = `informe-${ANTERIOR.year}-${ANTERIOR.month}`;

    it("un acta (también la de una reunión) NO da por hecho el informe; el informe sí", async () => {
      await generar({ outputFiles: ACTA });
      await generar({ outputFiles: ACTA, type: "acta", meetingId: "m1" });
      expect((await informes())[DEL_MES]).toBe("pending");
      await generar();
      expect((await informes())[DEL_MES]).toBe("done");
      expect((await informes(pinos))[DEL_MES]).toBe("pending"); // la otra copropiedad sigue debiendo el suyo
    });

    it("el del mes pasado queda pendiente (vencido) hasta que se genera, y entonces desaparece", async () => {
      expect((await informes())[DEL_ANTERIOR]).toBe("pending");
      await generar({ ...ANTERIOR, outputFiles: ACTA });
      expect((await informes())[DEL_ANTERIOR]).toBe("pending");
      await generar(ANTERIOR);
      expect(await informes()).toEqual({ [DEL_MES]: "pending" });
    });

    it("marcado a mano como hecho se conserva, para poder deshacerlo", async () => {
      const { PATCH } = await import("@/app/api/calendar/route");
      await PATCH(pedir("PATCH", "/api/calendar", { propertyId: rio, itemKey: DEL_ANTERIOR, action: "done" }));
      expect((await informes())[DEL_ANTERIOR]).toBe("done");
      await PATCH(pedir("PATCH", "/api/calendar", { propertyId: rio, itemKey: DEL_ANTERIOR, action: "undo" }));
      expect((await informes())[DEL_ANTERIOR]).toBe("pending");
    });

    it("a una copropiedad recién agregada no se le pide el del mes en que no estaba", async () => {
      const nueva = await db.property.create({ data: { userId: ana.id, name: "Recién llegada" } });
      expect(await informes(nueva.id)).toEqual({ [DEL_MES]: "pending" });
      await db.property.delete({ where: { id: nueva.id } });
    });

    it("lo que se oculta con «No aplica» vuelve al deshacerlo", async () => {
      const { GET, PATCH } = await import("@/app/api/calendar/route");
      const items = async () => ((await (await GET()).json()) as { items: Item[] }).items;
      const uno = (await items()).find((i) => i.source === "auto" && i.category !== "informe" && i.propertyId === rio)!;
      const estado = async () => (await items()).find((i) => i.key === uno.key && i.propertyId === rio)!.status;
      await PATCH(pedir("PATCH", "/api/calendar", { propertyId: rio, itemKey: uno.key, action: "dismiss" }));
      expect(await estado()).toBe("dismissed");
      await PATCH(pedir("PATCH", "/api/calendar", { propertyId: rio, itemKey: uno.key, action: "undo" }));
      expect(await estado()).toBe("pending");
    });
  });

  describe("un compromiso de una reunión llega a la Bitácora", () => {
    const TEXTO = "Pedir a la empresa de vigilancia el informe de rondas.";
    const llevar = async (meetingId: string, propertyId = rio) => {
      const { POST } = await import("@/app/api/calendar/route");
      return POST(pedir("POST", "/api/calendar", { propertyId, title: "Pedir el informe de rondas", dueDate: `${ANIO + 1}-01-15`, compromiso: { meetingId, texto: TEXTO } }));
    };

    it("queda como recordatorio con una clave que la pantalla reconoce, y no se repite", async () => {
      const { claveDeCompromiso } = await import("./meetings/compromisos");
      const m = await db.meeting.create({ data: { userId: ana.id, propertyId: rio, type: "consejo", title: "Consejo", date: new Date() } });
      expect((await llevar(m.id)).status).toBe(201);
      expect((await db.complianceRecord.findFirst())?.itemKey).toBe(claveDeCompromiso(m.id, TEXTO));
      const otra = await llevar(m.id);
      expect(otra.status).toBe(409);
      expect((await otra.json()).code).toBe("ya_existe");
      expect(await db.complianceRecord.count()).toBe(1);
      // Ni con la reunión en otra copropiedad ni con la de otra cuenta.
      expect((await llevar(m.id, pinos)).status).toBe(404);
      mundo.sesion = { user: beatriz };
      expect((await llevar(m.id, robles)).status).toBe(404);
      expect(await db.complianceRecord.count()).toBe(1);
    });
  });

  describe("Historial por páginas", () => {
    type Pagina = { items: { id: string; outputFiles: Record<string, string> | null }[]; siguiente: string | null; conteos: Record<string, number>; enCuenta?: number; enAlcance?: number; delAnio?: number };
    const historial = async (consulta: string): Promise<Pagina> => {
      const { GET } = await import("@/app/api/generations/route");
      const r = await GET(pedir("GET", `/api/generations?vista=historial&${consulta}`));
      expect(r.status).toBe(200);
      return r.json();
    };

    it("se llega a TODOS los documentos, sin repetir ni saltar ninguno, aunque pasen de 100", async () => {
      await db.generation.createMany({
        // Varios con la misma fecha: el orden tiene que ser estable entre páginas.
        data: Array.from({ length: 130 }, (_, i) => ({ id: `g${String(i).padStart(3, "0")}`, userId: ana.id, propertyId: rio, type: "custom", status: "completed", year: 2025, month: 1, inputFiles: [], outputFiles: INFORME, createdAt: hace(Math.floor(i / 7)) })),
      });
      await generar({ userId: beatriz.id, propertyId: robles });
      const vistos: string[] = [];
      let cursor: string | null = "";
      let vueltas = 0;
      do {
        const p: Pagina = await historial(`limite=40&cursor=${cursor}`);
        vistos.push(...p.items.map((i) => i.id));
        cursor = p.siguiente;
        expect(p.conteos.all).toBe(130);
      } while (cursor && ++vueltas < 10);
      expect(vistos).toHaveLength(130);
      expect(new Set(vistos).size).toBe(130);
    });

    it("filtra por documento, estado, copropiedad y búsqueda, con los conteos de cada pestaña", async () => {
      await generar({ id: "informe-marzo", year: 2025, month: 3 });
      await generar({ id: "acta-marzo", year: 2025, month: 3, outputFiles: ACTA, propertyId: pinos });
      await generar({ id: "acta-mayo", year: 2024, month: 5, outputFiles: { ...ACTA, actaMarkdown: "x" } });
      await generar({ id: "fallida", year: 2025, month: 3, status: "failed", outputFiles: undefined });
      const ids = async (c: string) => (await historial(c)).items.map((i) => i.id).sort();

      expect(await ids("tipo=acta")).toEqual(["acta-marzo", "acta-mayo"]);
      expect((await historial("tipo=acta")).conteos).toEqual({ all: 4, informe: 1, acta: 2, presentacion: 0 });
      expect(await ids("estado=failed")).toEqual(["fallida"]);
      expect(await ids(`propiedad=${pinos}`)).toEqual(["acta-marzo"]);
      expect(await ids("q=acta")).toEqual(["acta-marzo", "acta-mayo"]);
      expect(await ids("q=marzo 2025")).toEqual(["acta-marzo", "fallida", "informe-marzo"]);
      expect(await ids("q=torres rio")).toEqual(["acta-mayo", "fallida", "informe-marzo"]); // sin tilde también
      expect(await ids("q=acta de pinos")).toEqual(["acta-marzo"]);
      expect(await ids("q=error")).toEqual(["fallida"]);
      expect(await ids("q=zzz")).toEqual([]);
      // Los enlaces son los de descarga, nunca los del almacenamiento.
      expect((await historial("tipo=informe")).items[0].outputFiles).toEqual({ informeHtml: "/api/download/informe-marzo/informe" });
      expect(await historial(`propiedad=${pinos}`)).toMatchObject({ enCuenta: 4, enAlcance: 1 });
    });

    it("un cursor o una copropiedad de otra cuenta no muestran nada ajeno", async () => {
      await generar({ id: "mia" });
      await generar({ id: "ajena", userId: beatriz.id, propertyId: robles });
      expect((await historial("cursor=ajena")).items.map((i) => i.id)).toEqual(["mia"]);
      expect((await historial(`propiedad=${robles}`)).items).toEqual([]);
      expect((await historial("q=robles")).items).toEqual([]);
    });

    it("sin parámetros sigue siendo la lista de siempre, y ?vista=meses dice qué hay en cada mes", async () => {
      const { GET } = await import("@/app/api/generations/route");
      await generar({ month: 2 });
      await generar({ month: 2, outputFiles: ACTA });
      await generar({ month: 3, propertyId: pinos, outputFiles: ACTA });
      await generar({ month: 4, status: "failed" });
      expect(Array.isArray(await (await GET(pedir("GET", "/api/generations"))).json())).toBe(true);
      const { meses } = await (await GET(pedir("GET", `/api/generations?vista=meses&anio=${ANIO}`))).json();
      expect(meses).toHaveLength(2);
      expect(meses).toContainEqual({ propertyId: rio, month: 2, informe: true, acta: true });
      expect(meses).toContainEqual({ propertyId: pinos, month: 3, informe: false, acta: true });
    });
  });

  it("Soporte: la respuesta del equipo cuenta como nueva hasta que se abre el ticket", async () => {
    const lista = await import("@/app/api/tickets/route");
    const detalle = await import("@/app/api/tickets/[id]/route");
    const nuevas = async () => (await (await lista.GET(pedir("GET", "/api/tickets?conteo=1"))).json()).nuevas;
    const t = await db.ticket.create({ data: { userId: ana.id, subject: "No carga" } });
    const mensaje = (over: object) => db.ticketMessage.create({ data: { ticketId: t.id, authorId: "adm", content: "x", fromAdmin: true, ...over } });
    const abrir = () => detalle.GET(pedir("GET", ""), { params: Promise.resolve({ id: t.id }) });

    await abrir();
    expect(await nuevas()).toBe(0);
    await mensaje({ internal: true });
    expect(await nuevas()).toBe(0); // una nota interna no se anuncia
    await mensaje({});
    expect(await nuevas()).toBe(1);
    mundo.sesion = { user: beatriz };
    expect(await nuevas()).toBe(0);
    mundo.sesion = { user: ana };
    const antes = (await db.ticket.findUnique({ where: { id: t.id } }))!.updatedAt;
    await abrir();
    expect(await nuevas()).toBe(0);
    expect((await db.ticket.findUnique({ where: { id: t.id } }))!.updatedAt).toEqual(antes); // leer no reordena el listado
  });
});
