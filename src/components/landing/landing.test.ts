import { describe, expect, it } from "vitest";
import { sumarDiasHabiles } from "@/lib/dias-habiles";
import { COMING_SOON } from "@/lib/feature-flags";
import { AGENT_IDS, COMING_SOON_AGENT_IDS } from "@/lib/agents";
import { elegirAgente } from "@/lib/agentes/enrutar";
import { PRUEBA_PUBLICA } from "@/lib/planes-publicos";
import { EJEMPLOS, PREGUNTAS, VENTANAS } from "./datos";

describe("la página de ventas no promete lo que no es", () => {
  it("cada ejemplo lo responde el agente que de verdad elegiría la app, y están los seis", () => {
    expect(EJEMPLOS.map((e) => e.agente).sort()).toEqual([...AGENT_IDS].sort());
    for (const e of EJEMPLOS) expect(elegirAgente(e.pide).agente, e.pide).toBe(e.agente);
  });
  it("el plazo del acta es el que calcula la app", () => {
    expect(sumarDiasHabiles("2027-03-12", 20)).toBe("2027-04-14");
    expect(EJEMPLOS.find((e) => e.agente === "chronos")!.respuesta[0]).toContain("14 de abril de 2027");
  });
  it("las cuentas cuadran", () => {
    expect((480_000_000 * 0.0125) / 12).toBe(500_000);
    expect([42 / 5, 35 / 2]).toEqual([8.4, 17.5]);
  });
  it("nada de lo que se anuncia está en pausa", () => {
    expect(Object.values(COMING_SOON).some(Boolean)).toBe(false);
    expect(COMING_SOON_AGENT_IDS).toEqual([]);
    expect(VENTANAS).toHaveLength(11);
  });
  it("los planes que se nombran por función son los que se exigen", () => {
    const business = VENTANAS.filter((v) => v.plan === "Business y Élite").map((v) => v.id);
    expect(business.sort()).toEqual(["cartera", "pagos", "pqrs", "presupuesto"]);
  });
  it("la prueba dice los topes reales", () => {
    expect(PREGUNTAS[0].r).toContain(`${PRUEBA_PUBLICA.documentos} generaciones`);
    expect(PREGUNTAS[0].r).toContain(`${PRUEBA_PUBLICA.horasDeReunion} horas`);
  });
});
