import { describe, expect, it } from "vitest";
import { correoEnTexto, correoEnviable, separarCorreos } from "./correos";

describe("correoEnviable", () => {
  it("acepta y limpia una dirección normal", () => {
    expect(correoEnviable("  Ana.Perez+ph@Correo.com.co ")).toBe("ana.perez+ph@correo.com.co");
  });
  it("rechaza lo que el proveedor rechaza (y tumbaría el lote de 100)", () => {
    for (const v of ["ana..perez@x.com", ".ana@x.com", "ana.@x.com", "ana@x..com", "ana@-x.com", "ana@x", "ana pérez@x.com", "ana@x.com, luis@x.com", "", null, 7]) {
      expect(correoEnviable(v), String(v)).toBeNull();
    }
  });
});

describe("correoEnTexto", () => {
  it("saca el correo del contacto que dejó el residente, aunque venga con el teléfono", () => {
    expect(correoEnTexto("Ana@x.com / 300 123 4567")).toBe("ana@x.com");
    expect(correoEnTexto("300 123 4567")).toBeNull();
    expect(correoEnTexto(null)).toBeNull();
  });
});

describe("separarCorreos", () => {
  it("quita repetidos sin distinguir mayúsculas y aparta los mal escritos", () => {
    expect(separarCorreos(["a@x.co", "A@X.co", "ana..p@x.co", null, " "])).toEqual({ enviables: ["a@x.co"], malEscritos: ["ana..p@x.co"] });
  });
});
