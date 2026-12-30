import { describe, expect, it } from "vitest";
import { desvio, desvioEnElBisel, mapaDeLente } from "./lente";

describe("lente de vidrio", () => {
  it("dobla más en el filo, menos hacia adentro y nada donde termina el bisel", () => {
    const pasos = [0.02, 0.1, 0.25, 0.5, 0.8].map(desvioEnElBisel);
    expect(pasos).toEqual([...pasos].sort((a, b) => b - a));
    expect(desvioEnElBisel(0)).toBeLessThanOrEqual(1);
    expect(desvioEnElBisel(1)).toBe(0);
  });
  it("el centro queda quieto y los cuatro lados empujan hacia adentro", () => {
    expect(desvio(200, 50, 400, 100, 28, 20)).toEqual([0, 0]);
    expect(desvio(1, 50, 400, 100, 28, 20)[0]).toBeGreaterThan(0);
    expect(desvio(399, 50, 400, 100, 28, 20)[0]).toBeLessThan(0);
    expect(desvio(200, 1, 400, 100, 28, 20)[1]).toBeGreaterThan(0);
    expect(desvio(200, 99, 400, 100, 28, 20)[1]).toBeLessThan(0);
  });
  it("en la esquina empuja en diagonal, y fuera de la curva no hay vidrio", () => {
    const [dx, dy] = desvio(9.5, 9.5, 400, 100, 28, 20);
    expect(dx).toBeGreaterThan(0);
    expect(dx).toBeCloseTo(dy, 6);
    expect(desvio(1, 1, 400, 100, 28, 20)).toEqual([0, 0]);
  });
  it("el mapa es neutro en el centro y sirve también para cápsulas más bajas que su radio", () => {
    const m = mapaDeLente(60, 20, 999, 8);
    const i = (10 * 60 + 30) * 4;
    expect([...m.slice(i, i + 4)]).toEqual([128, 128, 128, 255]);
    expect(m).toHaveLength(60 * 20 * 4);
  });
});
