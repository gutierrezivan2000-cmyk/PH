import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import type { NextRequest } from "next/server";

const db = vi.hoisted(() => ({
  property: { findFirst: vi.fn() },
  unit: { findMany: vi.fn(), updateMany: vi.fn(), findUnique: vi.fn() },
  user: { findUnique: vi.fn() },
  rateLimit: { deleteMany: vi.fn() },
}));
const limite = vi.hoisted(() => ({ rateLimit: vi.fn() }));
const cartera = vi.hoisted(() => ({ requireCartera: vi.fn() }));
const correo = vi.hoisted(() => ({ sendPortalLinkEmails: vi.fn() }));
const cuota = vi.hoisted(() => ({ getEmailQuota: vi.fn(), reservarEmails: vi.fn(), liberarEmails: vi.fn() }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/cartera-server", () => ({ ...cartera, requireAcceso: cartera.requireCartera }));
vi.mock("@/lib/email", () => correo);
vi.mock("@/lib/email-quota", () => cuota);
vi.mock("@/lib/rate-limit", () => limite);

/** La cabecera Host puede ser la del panel de administración (otro subdominio): el enlace no debe salir de ahí. */
const peticion = (body: unknown) =>
  ({ json: async () => body, headers: new Headers({ host: "admin.ejemplo.co" }) }) as unknown as NextRequest;

async function cargarRuta() {
  vi.resetModules();
  return (await import("./route")).POST;
}

let errores: MockInstance<typeof console.error>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.ejemplo.co");
  errores = vi.spyOn(console, "error").mockImplementation(() => {});

  cartera.requireCartera.mockResolvedValue({ userId: "adm1", accessStatus: "active" });
  db.property.findFirst.mockResolvedValue({ id: "p1", name: "Los Pinos" });
  db.unit.findMany.mockResolvedValue([{ id: "un1", label: "Apto 101", email: "res@x.co", portalToken: null }]);
  db.unit.updateMany.mockResolvedValue({ count: 1 });
  db.rateLimit.deleteMany.mockResolvedValue({ count: 1 });
  limite.rateLimit.mockResolvedValue({ allowed: true });
  db.user.findUnique.mockResolvedValue({ name: "Ana", email: "ana@admin.co", company: null, logoUrl: null, brandColor: null });
  cuota.getEmailQuota.mockResolvedValue(3000);
  cuota.reservarEmails.mockResolvedValue({ allowed: true, used: 1, quota: 3000 });
  cuota.liberarEmails.mockResolvedValue(undefined);
  correo.sendPortalLinkEmails.mockResolvedValue({ sent: 1, failed: 0, failedUnits: [] });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/portal/send — dirección del enlace (urlBase)", () => {
  it("el enlace sale con NEXT_PUBLIC_APP_URL y no con la cabecera Host", async () => {
    const POST = await cargarRuta();
    const r = await POST(peticion({ propertyId: "p1" }));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, sent: 1 });
    const { recipients } = correo.sendPortalLinkEmails.mock.calls[0][0];
    expect(recipients).toHaveLength(1);
    expect(recipients[0].url).toMatch(/^https:\/\/app\.ejemplo\.co\/u\/[A-Za-z0-9_-]{20}$/);
  });

  it("en producción sin ninguna dirección responde 500 en español y no genera tokens, ni gasta cupo, ni envía", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "");
    vi.stubEnv("VERCEL_PROJECT_PRODUCTION_URL", "");
    vi.stubEnv("VERCEL_URL", "");
    const POST = await cargarRuta();
    const r = await POST(peticion({ propertyId: "p1" }));
    expect(r.status).toBe(500);
    const { error } = await r.json();
    expect(error).toMatch(/dirección pública/);
    expect(error).not.toContain("localhost");
    expect(db.unit.updateMany).not.toHaveBeenCalled();
    expect(cuota.reservarEmails).not.toHaveBeenCalled();
    expect(correo.sendPortalLinkEmails).not.toHaveBeenCalled();
    expect(errores.mock.calls.map((c: unknown[]) => c.map(String).join(" ")).join("\n")).toContain("NEXT_PUBLIC_APP_URL");
  });

  it("sin propertyId sigue respondiendo 400", async () => {
    const POST = await cargarRuta();
    expect((await POST(peticion({}))).status).toBe(400);
  });
});

describe("POST /api/portal/send — sin duplicados ni enlaces muertos", () => {
  it("doble clic: el segundo responde 429 y no manda nada", async () => {
    limite.rateLimit.mockResolvedValue({ allowed: false, retryAfterSec: 50 });
    const POST = await cargarRuta();
    expect((await POST(peticion({ propertyId: "p1" }))).status).toBe(429);
    expect(cuota.reservarEmails).not.toHaveBeenCalled();
    expect(correo.sendPortalLinkEmails).not.toHaveBeenCalled();
  });

  it("si otra petición ya creó el enlace, usa ese y no lo pisa", async () => {
    db.unit.updateMany.mockResolvedValue({ count: 0 });
    db.unit.findUnique.mockResolvedValue({ portalToken: "tok-que-ya-salio-0001" });
    const POST = await cargarRuta();
    await POST(peticion({ propertyId: "p1" }));
    expect(correo.sendPortalLinkEmails.mock.calls[0][0].recipients[0].url).toBe("https://app.ejemplo.co/u/tok-que-ya-salio-0001");
  });

  it("si el enlace no se pudo guardar no se manda uno que no abre, y el cupo se devuelve", async () => {
    db.unit.updateMany.mockRejectedValue(new Error("base caída"));
    db.unit.findUnique.mockResolvedValue({ portalToken: null });
    correo.sendPortalLinkEmails.mockResolvedValue({ sent: 0, failed: 0, failedUnits: [] });
    const POST = await cargarRuta();
    expect((await POST(peticion({ propertyId: "p1" }))).status).toBe(502);
    expect(correo.sendPortalLinkEmails.mock.calls[0][0].recipients).toEqual([]);
    expect(cuota.liberarEmails).toHaveBeenCalledWith("adm1", 1);
  });

  it("sin cupo: 403 y no envía", async () => {
    cuota.reservarEmails.mockResolvedValue({ allowed: false, reason: "Supera la cuota" });
    const POST = await cargarRuta();
    const r = await POST(peticion({ propertyId: "p1" }));
    expect(r.status).toBe(403);
    expect((await r.json()).code).toBe("email_quota");
    expect(correo.sendPortalLinkEmails).not.toHaveBeenCalled();
  });
});
