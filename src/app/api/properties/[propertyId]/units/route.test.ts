import { beforeEach, describe, expect, it, vi } from "vitest";

const { db, sesion } = vi.hoisted(() => ({
  db: {
    property: { findFirst: vi.fn() },
    unit: { count: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), createMany: vi.fn(), update: vi.fn() },
  },
  sesion: { actual: null as { user?: { id?: string } } | null },
}));
vi.mock("@/lib/auth", () => ({ auth: async () => sesion.actual }));
vi.mock("@/lib/db", () => ({ db }));
vi.mock("@/lib/agentes/eventos", () => ({ registrarEvento: async () => {} }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));

import { POST, PATCH } from "./route";

const ctx = { params: Promise.resolve({ propertyId: "prop1" }) };
const post = (body: unknown) =>
  POST(new Request("http://localhost:3000/api/properties/prop1/units", { method: "POST", body: JSON.stringify(body) }) as never, ctx);
const patch = (body: unknown) =>
  PATCH(new Request("http://localhost:3000/api/properties/prop1/units", { method: "PATCH", body: JSON.stringify(body) }) as never, ctx);

beforeEach(() => {
  vi.stubEnv("DEMO_MODE", "false");
  vi.spyOn(console, "error").mockImplementation(() => {});
  sesion.actual = { user: { id: "u1" } };
  db.property.findFirst.mockReset().mockResolvedValue({ id: "prop1" });
  db.unit.count.mockReset().mockResolvedValue(0);
  db.unit.findMany.mockReset().mockResolvedValue([]);
  db.unit.findFirst.mockReset().mockResolvedValue({ id: "x" });
  db.unit.createMany.mockReset().mockResolvedValue({ count: 1 });
  db.unit.update.mockReset().mockResolvedValue({});
});

describe("POST units: correos", () => {
  it("sigue extrayendo el correo de una línea normal", async () => {
    const r = await post({ lines: "Apto 101, María, Maria@X.com, 350.000" });
    expect(r.status).toBe(201);
    expect(db.unit.createMany.mock.calls[0][0].data[0]).toMatchObject({ label: "Apto 101", email: "maria@x.com" });
  });

  it("una línea enorme sin '@' se procesa rápido (sin ReDoS)", async () => {
    const t0 = Date.now();
    const r = await post({ lines: "a".repeat(1_000_000) });
    expect(r.status).toBe(201);
    expect(Date.now() - t0).toBeLessThan(2000);
  });

  it("un correo enorme en units[] se descarta rápido", async () => {
    const t0 = Date.now();
    const r = await post({ units: [{ label: "x", email: "a".repeat(1_000_000) }] });
    expect(r.status).toBe(201);
    expect(db.unit.createMany.mock.calls[0][0].data[0].email).toBeNull();
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe("PATCH units: correo", () => {
  it("rechaza (400) un correo de más de 254 caracteres", async () => {
    const r = await patch({ id: "x", email: `${"a".repeat(60)}@${"b".repeat(250)}.com` });
    expect(r.status).toBe(400);
    expect(db.unit.update).not.toHaveBeenCalled();
  });

  it("acepta un correo válido", async () => {
    const r = await patch({ id: "x", email: "Ana@Casa.co" });
    expect(r.status).toBe(200);
    expect(db.unit.update).toHaveBeenCalledWith({ where: { id: "x" }, data: { email: "ana@casa.co" } });
  });
});

describe("PATCH units: «Editar datos» del residente", () => {
  const cambio = () => db.unit.update.mock.calls[0]?.[0].data;

  it("guarda nombre, residente, correo y teléfono (el celular queda en dígitos)", async () => {
    db.unit.findFirst.mockResolvedValue({ id: "x", label: "Apto 101" });
    const r = await patch({ id: "x", label: "Apto 101A", residentName: " Luis Gómez ", email: "Luis@X.co", phone: "+57 300 123-4567" });
    expect(r.status).toBe(200);
    expect(cambio()).toEqual({ label: "Apto 101A", residentName: "Luis Gómez", email: "luis@x.co", phone: "3001234567" });
  });

  it("vaciar un dato lo borra; no mandarlo lo deja igual", async () => {
    await patch({ id: "x", email: "", phone: "" });
    expect(cambio()).toEqual({ email: null, phone: null });
  });

  it.each(["300 111 2233 / 310 444 5566", "123", "llamar a Ana 3001234567"])("un teléfono que no es UN número (%s) se rechaza sin guardar nada", async (phone) => {
    const r = await patch({ id: "x", residentName: "Ana", phone });
    expect(r.status).toBe(400);
    expect((await r.json()).error).toContain("un solo número");
    expect(db.unit.update).not.toHaveBeenCalled();
  });

  it("no puede quedar con el nombre de otra unidad; corregir mayúsculas o espacios del propio sí", async () => {
    db.unit.findFirst.mockResolvedValue({ id: "x", label: "apto  101" });
    db.unit.findMany.mockResolvedValue([{ label: "Apto 102" }]);
    expect((await patch({ id: "x", label: "APTO 102" })).status).toBe(409);
    expect(db.unit.update).not.toHaveBeenCalled();
    expect((await patch({ id: "x", label: "Apto 101" })).status).toBe(200);
  });
});

describe("POST units: volver a subir un listado", () => {
  it("dice cuántas ya existían y no las duplica", async () => {
    db.unit.findMany.mockResolvedValue([{ label: "Apto 101", email: null }]);
    const r = await post({ units: [{ label: "APTO 101", email: "nuevo@x.co" }, { label: "Apto 102" }] });
    expect(await r.json()).toEqual({ created: 1, skipped: 1 });
  });
});
