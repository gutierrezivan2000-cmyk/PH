import { describe, expect, it } from "vitest";
import { bloqueoPorUso, esLimiteDePlan } from "./limite-de-plan";

const uso = (planStatus: string, mes: number, dia: number, topes = { generationsPerDay: 3, generationsPerMonth: 15 }) => ({ planStatus, monthlyGenerations: mes, dailyGenerations: dia, limits: topes });

describe("bloqueoPorUso: se sabe antes de subir los archivos", () => {
  it("con cupo se puede; al llegar al tope del mes o del día, no", () => {
    expect(bloqueoPorUso(uso("active", 14, 2))).toBeNull();
    expect(bloqueoPorUso(uso("active", 15, 0))).toMatch(/15 generaciones de este mes/);
    expect(bloqueoPorUso(uso("grace", 5, 3))).toMatch(/3 generaciones de hoy/);
  });

  it("en la prueba gratis el tope es total y se ofrece un plan", () => {
    const topes = { generationsPerDay: 2, generationsPerMonth: 5 };
    expect(bloqueoPorUso(uso("trialing", 5, 0, topes))).toMatch(/5 generaciones de tu prueba gratis.*plan/);
    expect(bloqueoPorUso(uso("trialing", 2, 2, topes))).toMatch(/mañana o elige un plan/);
  });

  it("sin suscripción vigente dice qué pasó", () => {
    for (const e of ["trial_expired", "expired", "canceled", "past_due", "none"]) expect(bloqueoPorUso(uso(e, 0, 0)), e).toBeTruthy();
  });

  it("no bloquea a quien no tiene topes ni cuando no se sabe: decide el servidor", () => {
    expect(bloqueoPorUso(uso("beta", 900, 90))).toBeNull();
    expect(bloqueoPorUso(uso("testing", 900, 90))).toBeNull();
    expect(bloqueoPorUso(uso("unknown", 900, 90))).toBeNull();
    expect(bloqueoPorUso(null)).toBeNull();
    expect(bloqueoPorUso({ planStatus: "active" })).toBeNull();
  });
});

it("esLimiteDePlan reconoce los códigos del servidor y nada más", () => {
  for (const code of ["limite_plan", "property_limit", "subscription_required", "sin_suscripcion", "plan_upgrade"]) expect(esLimiteDePlan({ code }), code).toBe(true);
  for (const x of [null, undefined, "limite_plan", {}, { code: "session_stale" }, { code: 3 }]) expect(esLimiteDePlan(x)).toBe(false);
});
