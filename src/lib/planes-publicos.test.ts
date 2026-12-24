import { describe, expect, it } from "vitest";
import { PLANS, TRIAL_LIMITS } from "@/lib/epayco";
import { TRIAL_DAYS } from "@/lib/plan";
import { PLANES_PUBLICOS, PRUEBA_PUBLICA, enPesos } from "./planes-publicos";

describe("lo que se publica es lo que se aplica", () => {
  it.each(PLANES_PUBLICOS)("$nombre: precio, copropiedades, documentos y horas", (p) => {
    const real = PLANS[p.id];
    expect(p.cop).toBe(real.amount);
    expect(p.copropiedades ?? 999).toBe(real.maxProperties);
    expect(p.documentos).toBe(real.limits.generationsPerMonth);
    expect(p.horasDeReunion).toBe(real.limits.meetingHoursPerMonth);
    const texto = p.incluye.join(" ");
    expect(texto).toContain(`${p.documentos} generaciones`);
    expect(texto).toContain(`${p.horasDeReunion} horas`);
  });
  it("las proporciones de uso de los agentes son ciertas", () => {
    expect(PLANS.business.limits.chatBudgetUsd / PLANS.pro.limits.chatBudgetUsd).toBe(3);
    expect(PLANS.elite.limits.chatBudgetUsd / PLANS.pro.limits.chatBudgetUsd).toBe(8);
  });
  it("la prueba gratis", () => {
    expect(PRUEBA_PUBLICA).toEqual({ dias: TRIAL_DAYS, documentos: TRIAL_LIMITS.totalGenerations, horasDeReunion: TRIAL_LIMITS.meetingHoursTotal });
  });
  it("los pesos llevan puntos de miles", () => expect(enPesos(299_900)).toBe("$299.900"));
});
