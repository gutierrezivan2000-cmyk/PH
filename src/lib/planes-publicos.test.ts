import { describe, expect, it } from "vitest";
import { PLANS, TRIAL_LIMITS } from "@/lib/epayco";
import { TRIAL_DAYS } from "@/lib/plan";
import { canUseCartera } from "@/lib/cartera";
import { PLANES_PUBLICOS, PRUEBA_PUBLICA, enPesos, loQuePierdes } from "./planes-publicos";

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
  describe("loQuePierdes: se dice antes de pagar un plan menor", () => {
    it("subir, renovar o elegir Business en la prueba no quita nada", () => {
      for (const [a, b] of [["pro", "business"], ["pro", "pro"], ["business", "elite"], ["prueba", "business"]] as const) expect(loQuePierdes(a, b)).toEqual([]);
    });
    it("de Business a Pro se pierden Cartera, los pagos en línea, Presupuesto y PQRS, y baja el cupo", () => {
      const p = loQuePierdes("business", "pro").join(" | ");
      for (const t of ["Cartera", "pagos en línea", "Presupuesto", "PQRS", "hasta 3 copropiedades y 15 documentos al mes (hoy: 10 y 40)"]) expect(p).toContain(t);
      expect(p).not.toContain("Portafolio");
      // Es la misma regla que cierra los módulos en el servidor.
      expect([canUseCartera("active", "business"), canUseCartera("active", "pro")]).toEqual([true, false]);
    });
    it("de Élite: a Business solo lo del portafolio; a Pro, todo", () => {
      expect(loQuePierdes("elite", "business").join(" ")).not.toContain("Cartera");
      expect(loQuePierdes("elite", "business").join(" ")).toContain("(hoy: sin límite y 100)");
      expect(loQuePierdes("elite", "pro").join(" ")).toMatch(/Portafolio.*Cartera/);
    });
    it("la prueba abre los módulos de Business: elegir Pro también los cierra", () => {
      expect(loQuePierdes("prueba", "pro")).toHaveLength(4);
      expect(canUseCartera("trialing", "pro")).toBe(true);
    });
  });
  it("los pesos llevan puntos de miles", () => expect(enPesos(299_900)).toBe("$299.900"));
});
