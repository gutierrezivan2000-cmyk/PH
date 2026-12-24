import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, suscripcion } = vi.hoisted(() => ({
  db: {
    assembly: { findFirst: vi.fn(), updateMany: vi.fn(), update: vi.fn(), create: vi.fn() },
    property: { findFirst: vi.fn() },
  },
  suscripcion: { allowed: true as boolean, reason: undefined as string | undefined },
}));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", email: "jefe@x.com", role: "admin" } }) }));
vi.mock("@/lib/modulos-acceso", () => ({ exigirModulo: async () => ({ userId: "u1" }) }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));
vi.mock("@/lib/usage", () => ({ checkSubscriptionAccess: async () => ({ allowed: suscripcion.allowed, reason: suscripcion.reason }) }));
vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: async () => {} }));

import { PATCH, POST } from "./route";

const patch = (b: unknown) => PATCH(new Request("http://x/api/assemblies", { method: "PATCH", body: JSON.stringify(b) }) as never);

const post = (b: unknown) => POST(new Request("http://x/api/assemblies", { method: "POST", body: JSON.stringify(b) }) as never);

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  db.assembly.findFirst.mockReset();
  db.assembly.updateMany.mockReset();
  db.assembly.update.mockReset();
  db.assembly.updateMany.mockResolvedValue({ count: 1 });
  db.assembly.create.mockReset().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({ id: "a1", ...data }));
  db.property.findFirst.mockReset().mockResolvedValue({ id: "p1" });
  suscripcion.allowed = true;
  suscripcion.reason = undefined;
});

describe("PATCH asambleas: suscripción", () => {
  it("sin suscripción activa no cambia el estado de la asamblea", async () => {
    suscripcion.allowed = false;
    suscripcion.reason = "Tu prueba terminó. Activa tu suscripción para seguir.";
    const r = await patch({ id: "a1", action: "cancel" });
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ error: "Tu prueba terminó. Activa tu suscripción para seguir." });
    expect(db.assembly.findFirst).not.toHaveBeenCalled();
    expect(db.assembly.updateMany).not.toHaveBeenCalled();
    expect(db.assembly.update).not.toHaveBeenCalled();
  });

  it("con suscripción activa sigue el flujo normal (una asamblea que no es del usuario responde 404)", async () => {
    db.assembly.findFirst.mockResolvedValue(null);
    const r = await patch({ id: "a1", action: "cancel" });
    expect(r.status).toBe(404);
    expect(db.assembly.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "a1", userId: "u1" } }));
  });
});

describe("POST asambleas", () => {
  /** Una reunión a las 7 p. m. de Bogotá (medianoche UTC del día siguiente) dentro de `dias` días de calendario de Bogotá. */
  const enDias = (dias: number) => {
    const hoy = new Date(Date.now() - 5 * 3600_000).toISOString().slice(0, 10);
    return new Date(Date.parse(`${hoy}T19:00:00-05:00`) + dias * 86_400_000).toISOString();
  };
  const base = { propertyId: "p1", type: "ordinaria", modality: "presencial", location: "Salón social", agenda: ["Quórum"] };

  it("cuenta la antelación en días de Bogotá: una de las 7 p. m. a 14 días no aparece como 15", async () => {
    const corta = await (await post({ ...base, date: enDias(14) })).json();
    expect(corta).toMatchObject({ daysNotice: 14, antelacion: { nivel: "insuficiente" } });
    const buena = await (await post({ ...base, date: enDias(16) })).json();
    expect(buena).toMatchObject({ daysNotice: 16, antelacion: { nivel: "cumple" } });
  });

  it("sin lugar (o sin enlace, si es virtual) no se crea una convocatoria inservible", async () => {
    const r = await post({ ...base, location: "  ", date: enDias(20) });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toMatch(/lugar/);
    expect((await (await post({ ...base, modality: "virtual", location: "", date: enDias(20) })).json()).error).toMatch(/enlace/);
    expect(db.assembly.create).not.toHaveBeenCalled();
  });

  it("una copropiedad que no es de la cuenta responde 404 y no se crea nada", async () => {
    db.property.findFirst.mockResolvedValue(null);
    expect((await post({ ...base, date: enDias(20) })).status).toBe(404);
    expect(db.property.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "p1", userId: "u1" } }));
    expect(db.assembly.create).not.toHaveBeenCalled();
  });
});

describe("PATCH asambleas: estados", () => {
  const asamblea = (extra = {}) => ({
    id: "a1", propertyId: "p1", type: "ordinaria", status: "convocada", convokedAt: null, actaReadyAt: null,
    date: new Date(Date.now() + 20 * 86_400_000), ...extra,
  });

  it("reenviar la convocatoria no mueve la fecha del primer envío (es la prueba de la antelación)", async () => {
    db.assembly.findFirst.mockResolvedValue(asamblea());
    expect((await patch({ id: "a1", action: "mark_convoked" })).status).toBe(200);
    expect(db.assembly.updateMany.mock.calls[0][0].data.convokedAt).toBeInstanceOf(Date);
    db.assembly.updateMany.mockClear();
    db.assembly.findFirst.mockResolvedValue(asamblea({ convokedAt: new Date("2027-01-02T12:00:00Z") }));
    expect((await patch({ id: "a1", action: "mark_convoked" })).status).toBe(200);
    expect(db.assembly.updateMany).not.toHaveBeenCalled();
  });

  it("no acepta el acta de una reunión que no ha llegado", async () => {
    db.assembly.findFirst.mockResolvedValue(asamblea());
    const r = await patch({ id: "a1", action: "acta_ready" });
    expect(r.status).toBe(409);
    expect(db.assembly.updateMany).not.toHaveBeenCalled();
  });

  it("cada cambio va atado al dueño y al estado que se leyó", async () => {
    db.assembly.findFirst.mockResolvedValue(asamblea());
    await patch({ id: "a1", action: "cancel" });
    expect(db.assembly.updateMany).toHaveBeenCalledWith({
      where: { id: "a1", userId: "u1", status: "convocada", convokedAt: null, actaReadyAt: null },
      data: { status: "cancelada" },
    });
  });
});
