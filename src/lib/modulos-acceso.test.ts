import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { auth, usuarios, acceso } = vi.hoisted(() => ({ auth: vi.fn(), usuarios: { findUnique: vi.fn() }, acceso: vi.fn() }));
vi.mock("@/lib/usage", () => ({ checkSubscriptionAccess: (...a: unknown[]) => acceso(...a) }));
vi.mock("@/lib/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("@/lib/db", () => ({ db: { user: usuarios } }));

import { MODO_DE_MODULO, MODULOS_PAUSADOS, esDePiloto, moduloVisible, type ModoModulo } from "./feature-flags";
import { exigirModulo, moduloAbiertoParaPropietario, modulosVisiblesDe } from "./modulos-acceso";

const todos = (m: ModoModulo) => Object.fromEntries(MODULOS_PAUSADOS.map((k) => [k, m])) as Record<(typeof MODULOS_PAUSADOS)[number], ModoModulo>;

/** Pone los seis módulos en un modo durante una prueba (se restaura al terminar). */
const lanzadoComo = (m: ModoModulo) => Object.assign(MODO_DE_MODULO, todos(m));
const PUBLICADO = { ...MODO_DE_MODULO };

beforeEach(() => {
  Object.assign(MODO_DE_MODULO, PUBLICADO);
  acceso.mockReset();
  acceso.mockResolvedValue({ allowed: true, status: "active" });
  vi.stubEnv("DEMO_MODE", "false");
  vi.stubEnv("ADMIN_EMAILS", "");
  vi.stubEnv("PILOTO_EMAILS", "tester@x.com, Otra@X.com");
  auth.mockReset();
  usuarios.findUnique.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("moduloVisible", () => {
  it("en piloto lo usan los admins, los propietarios y los testers; los demás no", () => {
    const m = todos("piloto");
    expect(moduloVisible("cartera", { role: "admin" }, m)).toBe(true);
    expect(moduloVisible("cartera", { role: "user", adminDeEntorno: true }, m)).toBe(true);
    expect(moduloVisible("cartera", { role: "user", enPiloto: true }, m)).toBe(true);
    expect(moduloVisible("cartera", { role: "user" }, m)).toBe(false);
    expect(moduloVisible("cartera", null, m)).toBe(false);
  });
  it("«oculto» no lo usa nadie y «todos» lo usa cualquiera", () => {
    expect(moduloVisible("pqrs", { role: "admin" }, todos("oculto"))).toBe(false);
    expect(moduloVisible("pqrs", { role: "user" }, todos("todos"))).toBe(true);
    expect(moduloVisible("pqrs", null, todos("todos"))).toBe(true);
  });
  it("hoy los seis módulos están abiertos a todas las cuentas", () => {
    for (const k of MODULOS_PAUSADOS) expect(MODO_DE_MODULO[k], k).toBe("todos");
  });
});

describe("esDePiloto", () => {
  it("compara sin importar mayúsculas ni espacios", () => {
    expect(esDePiloto("TESTER@x.com")).toBe(true);
    expect(esDePiloto("otra@x.com")).toBe(true);
    expect(esDePiloto("nadie@x.com")).toBe(false);
    expect(esDePiloto(null)).toBe(false);
    expect(esDePiloto("x@x.com", "")).toBe(false);
  });
});

describe("exigirModulo (rutas de la API)", () => {
  it("sin sesión: 401", async () => {
    auth.mockResolvedValue(null);
    const r = await exigirModulo("comunicados");
    expect("error" in r && r.error.status).toBe(401);
  });
  it("en piloto, una cuenta común recibe 404 (no se revela que existe)", async () => {
    lanzadoComo("piloto");
    auth.mockResolvedValue({ user: { id: "u1", email: "cliente@x.com", role: "user" } });
    const r = await exigirModulo("comunicados");
    expect("error" in r && r.error.status).toBe(404);
  });
  it("abierto: una cuenta común entra; para crear o cambiar algo necesita además un plan o una prueba vigente", async () => {
    auth.mockResolvedValue({ user: { id: "u1", email: "cliente@x.com", role: "user" } });
    expect(await exigirModulo("comunicados")).toEqual({ userId: "u1" });
    expect(await exigirModulo("comunicados", { escribe: true })).toEqual({ userId: "u1" });
    acceso.mockResolvedValue({ allowed: false, status: "trial_expired", reason: "Tu período de prueba terminó." });
    expect(await exigirModulo("comunicados")).toEqual({ userId: "u1" }); // lo suyo se puede seguir consultando
    const r = await exigirModulo("comunicados", { escribe: true });
    expect("error" in r && r.error.status).toBe(402);
    expect("error" in r && (await r.error.json())).toMatchObject({ code: "sin_suscripcion", error: "Tu período de prueba terminó." });
  });
  it("en piloto, un admin pasa, un tester de PILOTO_EMAILS pasa y el demo no", async () => {
    lanzadoComo("piloto");
    auth.mockResolvedValue({ user: { id: "a1", email: "jefe@x.com", role: "admin" } });
    expect(await exigirModulo("asambleas")).toEqual({ userId: "a1" });
    auth.mockResolvedValue({ user: { id: "t1", email: "tester@x.com", role: "user" } });
    expect(await exigirModulo("asambleas")).toEqual({ userId: "t1" });
    vi.stubEnv("DEMO_MODE", "true");
    auth.mockResolvedValue({ user: { id: "a1", email: "jefe@x.com", role: "admin" } });
    expect("error" in (await exigirModulo("asambleas"))).toBe(true);
  });
  it("en piloto, la cuenta del propietario fijo pasa aunque su rol aún no diga admin", async () => {
    lanzadoComo("piloto");
    auth.mockResolvedValue({ user: { id: "o1", email: "gutierrezivan2000@gmail.com", role: "user" } });
    expect(await exigirModulo("cartera")).toEqual({ userId: "o1" });
  });
});

describe("modulosVisiblesDe y portal de residentes", () => {
  it("en piloto devuelve un mapa por módulo según la cuenta", async () => {
    lanzadoComo("piloto");
    expect(Object.values(await modulosVisiblesDe({ email: "a@x.com", role: "admin" })).every(Boolean)).toBe(true);
    expect(Object.values(await modulosVisiblesDe({ email: "a@x.com", role: "user" })).some(Boolean)).toBe(false);
  });
  it("el portal está abierto si el módulo está abierto para el administrador dueño de la copropiedad", async () => {
    lanzadoComo("piloto");
    usuarios.findUnique.mockResolvedValue({ email: "jefe@x.com", role: "admin" });
    expect(await moduloAbiertoParaPropietario("cartera", "dueno")).toBe(true);
    usuarios.findUnique.mockResolvedValue({ email: "cliente@x.com", role: "user" });
    expect(await moduloAbiertoParaPropietario("cartera", "dueno")).toBe(false);
    usuarios.findUnique.mockResolvedValue(null);
    expect(await moduloAbiertoParaPropietario("pqrs", "nadie")).toBe(false);
  });
  it("si la base de datos falla, el portal queda cerrado (no se mueve dinero sin control)", async () => {
    usuarios.findUnique.mockRejectedValue(new Error("caída"));
    expect(await moduloAbiertoParaPropietario("cartera", "dueno")).toBe(false);
  });
});
