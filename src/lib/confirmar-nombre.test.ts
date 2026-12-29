import { expect, it } from "vitest";
import { mismoNombre } from "./confirmar-nombre";

it("confirma con el nombre escrito a mano, sin exigir tildes ni mayúsculas, y nunca con otro ni vacío", () => {
  expect(mismoNombre("  torres del  rio ", "Torres del Río")).toBe(true);
  for (const x of ["", " ", "Torres", "Torres del Río 2"]) expect(mismoNombre(x, "Torres del Río"), x).toBe(false);
  expect(mismoNombre("", "")).toBe(false);
});
