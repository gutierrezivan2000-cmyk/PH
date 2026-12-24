import { describe, expect, it } from "vitest";
import { NOTA_DEL_PLAZO, plazoDePqrs, textoDelPlazo } from "./pqrs";

const bogota = (fecha: string, hora = "12:00") => new Date(`${fecha}T${hora}:00-05:00`);
const abierta = (fecha: string, hora?: string) => ({ status: "radicado", createdAt: bogota(fecha, hora) });

describe("plazoDePqrs", () => {
  it("2026: 15 días hábiles desde el día siguiente, saltando fines de semana y festivos (12 de octubre)", () => {
    expect(plazoDePqrs(abierta("2026-10-02"), bogota("2026-10-05"))).toMatchObject({ vence: "2026-10-26", diasHabiles: 14, estado: "a_tiempo" });
  });

  it("2027: con San José y Semana Santa de por medio", () => {
    // Lunes 15 de marzo de 2027; no cuentan el 22, el 25 ni el 26.
    expect(plazoDePqrs(abierta("2027-03-15"), bogota("2027-03-16"))!.vence).toBe("2027-04-08");
  });

  it("una radicada a las 9 p. m. cuenta desde ese día en Bogotá, no desde el siguiente (que es el que ve el servidor en UTC)", () => {
    const noche = plazoDePqrs(abierta("2026-10-01", "21:00"), bogota("2026-10-02"))!;
    expect(noche.vence).toBe(plazoDePqrs(abierta("2026-10-01", "08:00"), bogota("2026-10-02"))!.vence);
  });

  it("semáforo: por vencer desde 3 días hábiles antes, «vence hoy» no es vencida, y al día siguiente sí", () => {
    const q = abierta("2026-10-02"); // vence el lunes 26
    expect(plazoDePqrs(q, bogota("2026-10-20"))!.estado).toBe("a_tiempo");
    expect(plazoDePqrs(q, bogota("2026-10-21"))).toMatchObject({ diasHabiles: 3, estado: "por_vencer" });
    const hoy = plazoDePqrs(q, bogota("2026-10-26", "23:30"))!;
    expect(hoy).toMatchObject({ diasHabiles: 0, estado: "por_vencer" });
    expect(textoDelPlazo(hoy)).toBe("Vence hoy");
    const tarde = plazoDePqrs(q, bogota("2026-10-28"))!;
    expect(tarde).toMatchObject({ diasHabiles: -2, estado: "vencida" });
    expect(textoDelPlazo(tarde)).toMatch(/^Venció hace 2 días hábiles \(26 .*oct/);
  });

  it("vencida en fin de semana: ya venció aunque no haya pasado ningún día hábil", () => {
    const q = { status: "en_proceso", createdAt: bogota("2026-11-30") }; // 15 hábiles → martes 22 de diciembre
    expect(plazoDePqrs(q, bogota("2026-12-22"))!.vence).toBe("2026-12-22");
    const viernes = { status: "radicado", createdAt: bogota("2026-11-20") }; // → lunes 14 de diciembre
    expect(plazoDePqrs(viernes, bogota("2026-12-14"))!.vence).toBe("2026-12-14");
    const p = plazoDePqrs({ status: "radicado", createdAt: bogota("2026-11-19") }, bogota("2026-12-12"))!; // vence viernes 11, hoy sábado
    expect(p).toMatchObject({ vence: "2026-12-11", diasHabiles: 0, estado: "vencida" });
    expect(textoDelPlazo(p)).toMatch(/^Venció el 11/);
  });

  it("resuelta o cerrada no tiene plazo", () => {
    expect(plazoDePqrs({ status: "resuelto", createdAt: bogota("2026-01-05") })).toBeNull();
    expect(plazoDePqrs({ status: "cerrado", createdAt: bogota("2026-01-05") })).toBeNull();
  });

  it("la nota dice que es una referencia y que manda el reglamento", () => {
    expect(NOTA_DEL_PLAZO).toMatch(/referencia/);
    expect(NOTA_DEL_PLAZO).toMatch(/reglamento/);
  });
});
