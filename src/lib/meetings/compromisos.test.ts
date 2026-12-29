import { describe, expect, it } from "vitest";
import { claveDeCompromiso, fechaDeCompromiso } from "./compromisos";

describe("fechaDeCompromiso", () => {
  const REUNION = "2026-09-15";
  it.each([
    ["Antes del 31 de octubre", "2026-10-31"],
    ["el 5 de noviembre de 2027", "2027-11-05"],
    ["1º de diciembre", "2026-12-01"],
    ["15 DE SEPTIEMBRE", "2026-09-15"],
    ["10 de febrero", "2027-02-10"], // ya pasó en 2026: es el próximo
    ["2026-10-03", "2026-10-03"],
    ["3/10/2026", "2026-10-03"],
  ])("«%s» → %s", (texto, esperado) => expect(fechaDeCompromiso(texto, REUNION)).toBe(esperado));

  it("lo que no es una fecha no se inventa", () => {
    for (const t of ["Esta semana", "Próxima reunión", "Mensual", "en 15 días", "31 de noviembre", "", null, undefined]) expect(fechaDeCompromiso(t, REUNION), String(t)).toBeNull();
  });
});

it("la clave depende de la reunión y del texto, no de mayúsculas, tildes ni espacios", () => {
  const a = claveDeCompromiso("m1", "Pedir la cotización");
  expect(claveDeCompromiso("m1", "  pedir la  cotizacion ")).toBe(a);
  expect(claveDeCompromiso("m2", "Pedir la cotización")).not.toBe(a);
  expect(claveDeCompromiso("m1", "Pedir otra cotización")).not.toBe(a);
  expect(a).toMatch(/^custom-reunion-m1-[0-9a-f]{8}$/);
});
