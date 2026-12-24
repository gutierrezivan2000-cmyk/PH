import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  property: { findFirst: vi.fn() },
  unit: { findMany: vi.fn() },
  user: { findUnique: vi.fn() },
  announcement: { create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
  rateLimit: { deleteMany: vi.fn() },
}));
const sesion = vi.hoisted(() => ({ auth: vi.fn() }));
const modulos = vi.hoisted(() => ({ exigirModulo: vi.fn() }));
const uso = vi.hoisted(() => ({ checkSubscriptionAccess: vi.fn() }));
const cuota = vi.hoisted(() => ({ getEmailQuota: vi.fn(), getEmailsSentThisMonth: vi.fn(), reservarEmails: vi.fn(), liberarEmails: vi.fn() }));
const correo = vi.hoisted(() => ({ sendAnnouncementEmails: vi.fn(), textToEmailHtml: vi.fn() }));
const limite = vi.hoisted(() => ({ rateLimit: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/auth", () => sesion);
vi.mock("@/lib/modulos-acceso", () => modulos);
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: vi.fn() }));
vi.mock("@/lib/usage", () => uso);
vi.mock("@/lib/email-quota", () => cuota);
vi.mock("@/lib/email", () => correo);
vi.mock("@/lib/rate-limit", () => limite);
vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: vi.fn() }));

const peticion = (body: unknown) =>
  ({ json: async () => body, headers: new Headers() }) as unknown as NextRequest;
const cuerpo = { propertyId: "p1", subject: "Aviso", content: "Hola vecinos" };

async function cargarRuta() {
  vi.resetModules();
  return (await import("./route")).POST;
}

let errores: MockInstance<typeof console.error>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DEMO_MODE", "false");
  errores = vi.spyOn(console, "error").mockImplementation(() => {});
  sesion.auth.mockResolvedValue({ user: { id: "adm1" } });
  modulos.exigirModulo.mockResolvedValue({});
  uso.checkSubscriptionAccess.mockResolvedValue({ allowed: true, status: "active" });
  db.property.findFirst.mockResolvedValue({ id: "p1", name: "Los Pinos" });
  db.unit.findMany.mockResolvedValue([{ email: "a@x.co" }, { email: "b@x.co" }]);
  db.user.findUnique.mockResolvedValue({ name: "Ana", email: "ana@admin.co", company: null, logoUrl: null, brandColor: null });
  db.announcement.create.mockResolvedValue({ id: "an1", subject: "Aviso" });
  db.announcement.update.mockResolvedValue({});
  db.announcement.deleteMany.mockResolvedValue({ count: 1 });
  db.rateLimit.deleteMany.mockResolvedValue({ count: 1 });
  cuota.getEmailQuota.mockResolvedValue(500);
  cuota.reservarEmails.mockResolvedValue({ allowed: true, used: 2, quota: 500 });
  cuota.liberarEmails.mockResolvedValue(undefined);
  correo.textToEmailHtml.mockReturnValue("<p>Hola</p>");
  correo.sendAnnouncementEmails.mockResolvedValue({ sent: 2, failed: 0 });
  limite.rateLimit.mockResolvedValue({ allowed: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  void errores;
});

describe("POST /api/announcements — freno de ráfagas", () => {
  it("usa un límite por usuario que deniega si la base falla", async () => {
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(201);
    expect(limite.rateLimit).toHaveBeenCalledWith("announce:adm1", { max: 3, windowMs: 60_000, failClosed: true });
  });

  it("al superar el límite responde 429 y no revisa cuota ni envía", async () => {
    limite.rateLimit.mockResolvedValue({ allowed: false, retryAfterSec: 42 });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).toBe("42");
    expect(cuota.reservarEmails).not.toHaveBeenCalled();
    expect(correo.sendAnnouncementEmails).not.toHaveBeenCalled();
  });

  it("si la base falla (failClosed) responde 503 y no envía", async () => {
    limite.rateLimit.mockResolvedValue({ allowed: false, retryAfterSec: 30, unavailable: true });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(503);
    expect(correo.sendAnnouncementEmails).not.toHaveBeenCalled();
  });

  it("una cuota mensual agotada sigue respondiendo 403", async () => {
    cuota.reservarEmails.mockResolvedValue({ allowed: false, reason: "Supera la cuota" });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(403);
    expect(correo.sendAnnouncementEmails).not.toHaveBeenCalled();
  });
});

describe("POST /api/announcements — reserva atómica de cuota", () => {
  it("reserva ANTES de enviar, con la cuota del plan", async () => {
    const orden: string[] = [];
    cuota.reservarEmails.mockImplementation(async () => (orden.push("reservar"), { allowed: true, used: 2, quota: 500 }));
    correo.sendAnnouncementEmails.mockImplementation(async () => (orden.push("enviar"), { sent: 2, failed: 0 }));
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(201);
    expect(orden).toEqual(["reservar", "enviar"]);
    expect(cuota.reservarEmails).toHaveBeenCalledWith("adm1", 2, 500);
    expect(cuota.liberarEmails).toHaveBeenCalledWith("adm1", 0);
  });

  it("devuelve a la cuota lo que no se pudo enviar", async () => {
    correo.sendAnnouncementEmails.mockResolvedValue({ sent: 1, failed: 1 });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(201);
    expect(cuota.liberarEmails).toHaveBeenCalledWith("adm1", 1);
  });

  it("si no se envió ninguno (502) libera toda la reserva", async () => {
    correo.sendAnnouncementEmails.mockResolvedValue({ sent: 0, failed: 2 });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(502);
    expect(cuota.liberarEmails).toHaveBeenCalledWith("adm1", 2);
  });

  it("si el envío lanza, libera toda la reserva y responde 500", async () => {
    correo.sendAnnouncementEmails.mockRejectedValue(new Error("smtp"));
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(500);
    expect(cuota.liberarEmails).toHaveBeenCalledWith("adm1", 2);
  });

  it("sobre la cuota: 403 con code email_quota y no envía", async () => {
    cuota.reservarEmails.mockResolvedValue({ allowed: false, reason: "Supera la cuota" });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(403);
    expect((await r.json()).code).toBe("email_quota");
    expect(correo.sendAnnouncementEmails).not.toHaveBeenCalled();
  });

  it("si la reserva no está disponible (base caída) responde 503 y no envía", async () => {
    cuota.reservarEmails.mockResolvedValue({ allowed: false, unavailable: true, reason: "No disponible" });
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(503);
    expect(correo.sendAnnouncementEmails).not.toHaveBeenCalled();
  });
});

describe("POST /api/announcements — nada sale dos veces y nada se pierde", () => {
  /** El candado de «una sola vez» es otro contador del mismo limitador: aquí se simula por propósito. */
  const conTurnoOcupado = () =>
    limite.rateLimit.mockImplementation(async (key: string) => (key.startsWith("comunicado:") ? { allowed: false, retryAfterSec: 500 } : { allowed: true }));

  it("el mismo comunicado otra vez (doble clic, dos pestañas): 409 y no se envía ni se gasta cupo", async () => {
    conTurnoOcupado();
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(409);
    expect((await r.json()).code).toBe("ya_enviado");
    expect(cuota.reservarEmails).not.toHaveBeenCalled();
    expect(correo.sendAnnouncementEmails).not.toHaveBeenCalled();
  });

  it("la huella no lleva el texto y no confunde copropiedades ni espacios de más en el asunto", async () => {
    const POST = await cargarRuta();
    const claves = async (b: object) => {
      limite.rateLimit.mockClear();
      await POST(peticion({ ...cuerpo, ...b }));
      return limite.rateLimit.mock.calls.map((c) => c[0] as string).find((k) => k.startsWith("comunicado:"))!;
    };
    const a = await claves({});
    expect(a).toMatch(/^comunicado:[0-9a-f]{40}$/);
    expect(await claves({ subject: " Aviso  " })).toBe(a);
    expect(await claves({ propertyId: "p2" })).not.toBe(a);
    expect(await claves({ content: "Otro texto" })).not.toBe(a);
  });

  it("el registro existe ANTES de enviar y se cierra después con cuántos salieron", async () => {
    const orden: string[] = [];
    db.announcement.create.mockImplementation(async () => (orden.push("registro"), { id: "an1", subject: "Aviso" }));
    correo.sendAnnouncementEmails.mockImplementation(async () => (orden.push("enviar"), { sent: 2, failed: 0, fallidos: [] }));
    db.announcement.update.mockImplementation(async () => (orden.push("cerrar"), {}));
    const POST = await cargarRuta();
    expect((await POST(peticion(cuerpo))).status).toBe(201);
    expect(orden).toEqual(["registro", "enviar", "cerrar"]);
    expect(db.announcement.create.mock.calls[0][0].data.status).toBe("sending");
    expect(db.announcement.update.mock.calls[0][0]).toMatchObject({ where: { id: "an1" }, data: { status: "sent", recipientCount: 2 } });
    expect(correo.sendAnnouncementEmails.mock.calls[0][0].clave).toBe("comunicado-an1");
  });

  it("si los correos salieron y la base falla al cerrar el registro, NO responde error (el administrador lo repetiría)", async () => {
    db.announcement.update.mockRejectedValue(new Error("base caída"));
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(201);
    expect(await r.json()).toMatchObject({ ok: true, sent: 2 });
    expect(db.rateLimit.deleteMany).not.toHaveBeenCalled(); // el candado sigue puesto
  });

  it("si no salió ninguno: borra el registro a medias y suelta el candado para poder reintentar", async () => {
    correo.sendAnnouncementEmails.mockResolvedValue({ sent: 0, failed: 2, fallidos: ["a@x.co", "b@x.co"] });
    const POST = await cargarRuta();
    expect((await POST(peticion(cuerpo))).status).toBe(502);
    expect(db.announcement.deleteMany).toHaveBeenCalledWith({ where: { id: "an1", userId: "adm1" } });
    expect(db.rateLimit.deleteMany).toHaveBeenCalledWith({ where: { key: expect.stringMatching(/^comunicado:/) } });
  });

  it("sin cupo tampoco queda bloqueado el reintento", async () => {
    cuota.reservarEmails.mockResolvedValue({ allowed: false, reason: "Supera la cuota" });
    const POST = await cargarRuta();
    expect((await POST(peticion(cuerpo))).status).toBe(403);
    expect(db.rateLimit.deleteMany).toHaveBeenCalled();
    expect(db.announcement.create).not.toHaveBeenCalled();
  });
});

describe("POST /api/announcements — destinatarios", () => {
  it("un correo mal escrito no deja sin comunicado a los demás, y se dice cuál es y cuántas unidades no tienen correo", async () => {
    db.unit.findMany.mockResolvedValue([{ email: "a@x.co" }, { email: "A@x.co" }, { email: "ana..p@x.co" }, { email: null }, { email: "b@x.co" }]);
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(correo.sendAnnouncementEmails.mock.calls[0][0].recipients).toEqual(["a@x.co", "b@x.co"]);
    expect(cuota.reservarEmails).toHaveBeenCalledWith("adm1", 2, 500);
    expect(await r.json()).toMatchObject({ sent: 2, sinSalir: ["ana..p@x.co"], totalSinSalir: 1, sinCorreo: 1 });
  });

  it("sin destinatarios: 400 claro, sin gastar cupo ni dejar registro", async () => {
    db.unit.findMany.mockResolvedValue([{ email: null }]);
    const POST = await cargarRuta();
    const r = await POST(peticion(cuerpo));
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/no tiene destinatarios/);
    db.unit.findMany.mockResolvedValue([{ email: "malo@" }]);
    expect((await (await POST(peticion(cuerpo))).json()).error).toMatch(/mal escritos/);
    expect(cuota.reservarEmails).not.toHaveBeenCalled();
    expect(db.announcement.create).not.toHaveBeenCalled();
  });

  it("la copropiedad de otra cuenta responde 404 y no se leen sus unidades", async () => {
    db.property.findFirst.mockResolvedValue(null);
    const POST = await cargarRuta();
    expect((await POST(peticion(cuerpo))).status).toBe(404);
    expect(db.property.findFirst.mock.calls[0][0].where).toEqual({ id: "p1", userId: "adm1" });
    expect(db.unit.findMany).not.toHaveBeenCalled();
  });
});
