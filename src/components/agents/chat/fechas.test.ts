import { describe, expect, it } from "vitest";
import { cuando, grupoDe, porGrupos } from "./fechas";

describe("fechas de las conversaciones", () => {
  const ahora = new Date(2026, 11, 28, 9, 0);
  it("agrupa por día de calendario", () => {
    const g = (...a: [number, number, number, number]) => grupoDe(new Date(...a).toISOString(), ahora);
    expect([g(2026, 11, 28, 1), g(2026, 11, 27, 23), g(2026, 11, 22, 12), g(2026, 11, 21, 12), g(2026, 9, 3, 12), g(2025, 10, 3, 12)]).toEqual(["Hoy", "Ayer", "Últimos 7 días", "Diciembre", "Octubre", "Noviembre de 2025"]);
  });
  it("la hora sola si es de hoy; con el día si no", () => {
    expect(cuando(new Date(2026, 11, 28, 8, 5).toISOString(), ahora)).not.toContain("dic");
    expect(cuando(new Date(2026, 10, 3, 8, 5).toISOString(), ahora)).toMatch(/^3 nov, /);
    expect(cuando("nada")).toBe("");
  });
  it("junta los consecutivos", () => {
    const c = (id: string, d: Date) => ({ id, updatedAt: d.toISOString() });
    expect(porGrupos([c("a", new Date(2026, 11, 28, 8)), c("b", new Date(2026, 11, 28, 1)), c("c", new Date(2026, 11, 27, 8))], ahora).map((x) => [x.grupo, x.chats.length])).toEqual([["Hoy", 2], ["Ayer", 1]]);
  });
});
