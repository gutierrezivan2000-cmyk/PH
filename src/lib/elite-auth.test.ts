/** Un plan Élite vencido deja consultar el portafolio, pero no lanzar lotes (que gastan IA). */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ acceso: { allowed: true, status: "active" } as { allowed: boolean; status: string; reason?: string }, plan: "elite" as string | null }));
vi.mock("@/lib/auth", () => ({ auth: async () => ({ user: { id: "u1", email: "a@x.co", name: "Ana" } }) }));
vi.mock("@/lib/db", () => ({ db: { subscription: { findUnique: async () => ({ planId: m.plan }) } } }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));
vi.mock("@/lib/usage", () => ({ checkSubscriptionAccess: async () => m.acceso }));

import { requireElite } from "./elite-auth";
import { rechazoSinVigencia } from "./elite-vigencia";

beforeEach(() => {
  m.acceso = { allowed: true, status: "active" };
  m.plan = "elite";
});

describe("requireElite", () => {
  it("vigente (también en los días de gracia): entra y puede lanzar", async () => {
    for (const status of ["active", "grace"]) {
      m.acceso = { allowed: true, status };
      const e = await requireElite();
      expect(e).toMatchObject({ plan: "elite" });
      expect(rechazoSinVigencia(e!)).toBeNull();
    }
  });
  it("vencido o cancelado: entra a consultar, y lanzar se rechaza con el motivo", async () => {
    m.acceso = { allowed: false, status: "expired", reason: "Tu plan venció. Renueva en Suscripción para seguir usando SOPH.IA." };
    const e = await requireElite();
    expect(e).toMatchObject({ plan: "elite", sinVigencia: expect.stringContaining("venció") });
    const r = rechazoSinVigencia(e!)!;
    expect(r.status).toBe(402);
    expect(await r.json()).toMatchObject({ error: expect.stringContaining("venció"), code: "sin_suscripcion" });
  });
  it("otro plan no entra; la beta sí, sin límite de vigencia", async () => {
    m.plan = "business";
    expect(await requireElite()).toBeNull();
    m.acceso = { allowed: true, status: "beta" };
    expect(rechazoSinVigencia((await requireElite())!)).toBeNull();
  });
});
