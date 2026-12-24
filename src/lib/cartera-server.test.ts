import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, acceso, plan } = vi.hoisted(() => ({ auth: vi.fn(), acceso: vi.fn(), plan: { actual: "business" as string | null } }));
vi.mock("@/lib/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("@/lib/usage", () => ({ checkSubscriptionAccess: (...a: unknown[]) => acceso(...a) }));
vi.mock("@/lib/db", () => ({ db: { subscription: { findUnique: async () => (plan.actual ? { planId: plan.actual } : null) } } }));
vi.mock("@/lib/ensure-admin-schema", () => ({ ensureAdminSchema: async () => {} }));

import { MODO_DE_MODULO, MODULOS_PAUSADOS } from "./feature-flags";
import { requireAcceso, requireCartera } from "./cartera-server";

const PUBLICADO = { ...MODO_DE_MODULO };
const enPiloto = () => { for (const k of MODULOS_PAUSADOS) MODO_DE_MODULO[k] = "piloto"; };

beforeEach(() => {
  Object.assign(MODO_DE_MODULO, PUBLICADO);
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("ADMIN_EMAILS", "");
  vi.stubEnv("PILOTO_EMAILS", "");
  auth.mockReset();
  acceso.mockReset();
  plan.actual = "business";
  acceso.mockResolvedValue({ allowed: true, status: "active" });
});
afterEach(() => vi.unstubAllEnvs());

const estado = (r: Awaited<ReturnType<typeof requireCartera>>) => ("error" in r ? r.error.status : 200);

describe("requireCartera con módulo en lanzamiento gradual", () => {
  it("abiertos: Business entra; Pro recibe 403 con el código que abre la pantalla de cambio de plan; la prueba gratis entra", async () => {
    auth.mockResolvedValue({ user: { id: "u1", email: "cliente@x.com", role: "user" } });
    for (const m of ["cartera", "presupuesto", "pqrs"] as const) expect(estado(await requireCartera(m)), m).toBe(200);
    plan.actual = "pro";
    for (const m of ["cartera", "presupuesto", "pqrs"] as const) {
      const r = await requireCartera(m);
      expect(estado(r), m).toBe(403);
      expect("error" in r && (await r.error.json())).toMatchObject({ code: "plan_upgrade", error: expect.stringContaining("Business") });
    }
    acceso.mockResolvedValue({ allowed: true, status: "trialing" });
    expect(estado(await requireCartera("cartera"))).toBe(200);
  });
  it("residentes y portal (requireAcceso): cualquier plan vigente entra; sin plan, no", async () => {
    auth.mockResolvedValue({ user: { id: "u1", email: "cliente@x.com", role: "user" } });
    plan.actual = "pro";
    expect(await requireAcceso()).toEqual({ userId: "u1", accessStatus: "active" });
    acceso.mockResolvedValue({ allowed: false, status: "expired", reason: "Tu plan venció." });
    const r = await requireAcceso();
    expect("error" in r && r.error.status).toBe(403);
    auth.mockResolvedValue(null);
    const s = await requireAcceso();
    expect("error" in s && s.error.status).toBe(401);
  });
  it("una cuenta Business común recibe 404 en Cartera, Presupuesto y PQRS mientras estén en piloto", async () => {
    enPiloto();
    auth.mockResolvedValue({ user: { id: "u1", email: "cliente@x.com", role: "user" } });
    for (const m of ["cartera", "presupuesto", "pqrs"] as const) expect(estado(await requireCartera(m)), m).toBe(404);
    expect(acceso).not.toHaveBeenCalled();
  });
  it("un admin entra", async () => {
    auth.mockResolvedValue({ user: { id: "a1", email: "jefe@x.com", role: "admin" } });
    expect(estado(await requireCartera("cartera"))).toBe(200);
  });
  it("las rutas que no son un módulo pausado (portal de residentes, pagos) no se cierran para una cuenta Business", async () => {
    auth.mockResolvedValue({ user: { id: "u1", email: "cliente@x.com", role: "user" } });
    expect(estado(await requireCartera())).toBe(200);
  });
  it("en piloto no se exige plan Business: un admin sin suscripción puede probar el módulo; sin módulo (pagos) el plan sigue mandando", async () => {
    enPiloto();
    plan.actual = null;
    acceso.mockResolvedValue({ allowed: true, status: "active" });
    auth.mockResolvedValue({ user: { id: "a1", email: "jefe@x.com", role: "admin" } });
    expect(estado(await requireCartera("cartera"))).toBe(200);
    expect(estado(await requireCartera())).toBe(403);
  });
  it("sin sesión: 401", async () => {
    auth.mockResolvedValue(null);
    expect(estado(await requireCartera("cartera"))).toBe(401);
  });
});
