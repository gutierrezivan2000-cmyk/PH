import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CAMPOS_DE_IDENTIDAD, codigoDeUsuario, comoCodigo, filtroDeBusqueda } from "./identidad";
import { finDeAcceso, periodoDeAcceso, validarAcceso } from "./acceso";
import { PROPIETARIOS, adminEmails, esAdminDeEntorno } from "../admin-emails";

describe("código de cliente", () => {
  it("son los últimos 6 caracteres del id, en mayúscula", () => {
    expect(codigoDeUsuario("cm9x2k1abcdef")).toBe("U-ABCDEF");
  });
  it("solo se toma como código lo que empieza por U-", () => {
    expect(comoCodigo("U-ab12cd")).toBe("ab12cd");
    expect(comoCodigo("ab12cd")).toBeNull();
    expect(comoCodigo("ana perez")).toBeNull();
  });
});

describe("qué datos del cliente ve el panel", () => {
  it("identidad, contacto y fechas sí; secretos nunca", () => {
    for (const k of ["name", "email", "image", "phone", "cargo", "company", "city", "createdAt", "lastLoginAt", "emailVerified", "termsAcceptedAt"]) {
      expect(CAMPOS_DE_IDENTIDAD, k).toHaveProperty(k, true);
    }
    for (const k of ["passwordHash", "epaycoPKey", "epaycoPublicKey", "epaycoPCustId"]) expect(CAMPOS_DE_IDENTIDAD).not.toHaveProperty(k);
  });
});

describe("búsqueda de clientes", () => {
  it("vacía no filtra", () => expect(filtroDeBusqueda("  ")).toBeNull());
  it("texto libre busca en nombre, correo, empresa, ciudad y teléfono, sin distinguir mayúsculas", () => {
    const c = { contains: "Ana", mode: "insensitive" };
    expect(filtroDeBusqueda(" Ana ")).toEqual({ OR: [{ name: c }, { email: c }, { company: c }, { city: c }, { phone: c }] });
  });
  it("un código busca por el final del id", () => {
    expect(filtroDeBusqueda("U-ABC123")).toEqual({ id: { endsWith: "abc123", mode: "insensitive" } });
  });
});

describe("propietarios", () => {
  beforeEach(() => vi.stubEnv("ADMIN_EMAILS", ""));
  afterEach(() => vi.unstubAllEnvs());
  it("la cuenta del dueño es admin aunque ADMIN_EMAILS esté vacía, sin importar mayúsculas", () => {
    expect(PROPIETARIOS).toContain("gutierrezivan2000@gmail.com");
    expect(esAdminDeEntorno("GutierrezIvan2000@Gmail.com")).toBe(true);
    expect(esAdminDeEntorno("otra@gmail.com")).toBe(false);
    expect(esAdminDeEntorno(null)).toBe(false);
  });
  it("suma los de ADMIN_EMAILS sin repetir", () => {
    vi.stubEnv("ADMIN_EMAILS", " Socio@x.com , gutierrezivan2000@gmail.com ");
    expect(adminEmails()).toEqual(["gutierrezivan2000@gmail.com", "socio@x.com"]);
    expect(esAdminDeEntorno("socio@x.com")).toBe(true);
  });
});

describe("dar acceso", () => {
  it("acepta plan y días válidos", () => {
    expect(validarAcceso({ planId: "pro", dias: 30 })).toEqual({ ok: true, acceso: { planId: "pro", dias: 30 } });
    expect(validarAcceso({ planId: "elite", dias: "365" })).toMatchObject({ ok: true });
  });
  it.each([[{ planId: "free", dias: 5 }], [{ planId: "pro", dias: 0 }], [{ planId: "pro", dias: 366 }], [{ planId: "pro", dias: 1.5 }], [{ planId: "pro" }], [null]])("rechaza %j", (e) => {
    expect(validarAcceso(e)).toMatchObject({ ok: false });
  });
  it("el fin es desde ahora más los días", () => {
    expect(finDeAcceso(new Date("2026-10-09T00:00:00Z"), 30).toISOString()).toBe("2026-11-08T00:00:00.000Z");
  });
});

describe("dar acceso nunca quita lo que la cuenta ya tenía", () => {
  const hoy = new Date("2026-12-28T12:00:00Z");
  const en = (dias: number) => finDeAcceso(hoy, dias);
  const fin = (anterior: Parameters<typeof periodoDeAcceso>[0], planId: "pro" | "business" | "elite", dias: number) => periodoDeAcceso(anterior, { planId, dias }, hoy).currentPeriodEnd;

  it("mismo plan con 25 días pagados y 10 de cortesía: quedan 35, no 10", () => {
    const inicio = en(-5);
    const p = periodoDeAcceso({ planId: "plan-business-ph", status: "active", currentPeriodStart: inicio, currentPeriodEnd: en(25) }, { planId: "business", dias: 10 }, hoy);
    expect(p).toEqual({ currentPeriodStart: inicio, currentPeriodEnd: en(35) });
  });
  it("otro plan: no termina antes de la fecha que ya había pagado", () => {
    expect(fin({ planId: "pro", status: "active", currentPeriodEnd: en(25) }, "elite", 7)).toEqual(en(25));
    expect(fin({ planId: "pro", status: "active", currentPeriodEnd: en(25) }, "elite", 60)).toEqual(en(60));
  });
  it("una cuenta antigua activa sin fecha de fin sigue sin vencer", () => {
    expect(fin({ planId: "pro", status: "active", currentPeriodEnd: null }, "business", 30)).toBeNull();
  });
  it("sin nada por delante (nueva o vencida) cuenta desde hoy; ni la prueba ni lo ya pagado de una cancelada se acortan", () => {
    expect(fin(null, "pro", 30)).toEqual(en(30));
    expect(fin({ planId: "pro", status: "active", currentPeriodEnd: en(-2) }, "pro", 30)).toEqual(en(30));
    expect(fin({ planId: "pro", status: "canceled", currentPeriodEnd: en(20) }, "pro", 5)).toEqual(en(20));
    expect(fin({ planId: "pro", status: "trialing", currentPeriodEnd: en(6) }, "pro", 3)).toEqual(en(6));
  });
});

import { equipoAdministrador } from "./equipo";
describe("equipo administrador", () => {
  const d = new Date("2026-10-01T00:00:00Z");
  it("marca a los propietarios, incluye a los que aún no ingresan y pone primero a los propietarios", () => {
    const e = equipoAdministrador(
      [{ id: "u1", email: "socia@x.com", createdAt: d }, { id: "u2", email: "GutierrezIvan2000@gmail.com", createdAt: d }],
      ["gutierrezivan2000@gmail.com", "nuevo-dueno@x.com"],
    );
    expect(e.map((m) => [m.email, m.propietario, m.id])).toEqual([
      ["GutierrezIvan2000@gmail.com", true, "u2"],
      ["nuevo-dueno@x.com", true, null],
      ["socia@x.com", false, "u1"],
    ]);
  });
});
