import { describe, expect, it } from "vitest";
import { avisoDeLote } from "./aviso-lote";

describe("avisoDeLote", () => {
  it("si entraron todas, no hay nada que explicar", () => {
    expect(avisoDeLote(true, 200, { batchId: "b", created: 12, skippedNoData: 0, skippedExisting: 0, skippedCap: 0 })).toBeNull();
  });
  it("40 elegidas con cupo para 10: dice cuántas salieron, cuántas no y qué hacer", () => {
    const a = avisoDeLote(true, 200, { batchId: "b", created: 10, skippedNoData: 0, skippedExisting: 0, skippedCap: 30 });
    expect(a).toMatchObject({ tipo: "aviso", titulo: expect.stringContaining("10 copropiedades") });
    expect(a?.texto).toMatch(/30 no caben en el tope.*próximo mes/);
  });
  it("si no salió ninguna, junto al error va cada motivo", () => {
    const a = avisoDeLote(false, 400, { error: "Ninguna propiedad quedó lista para generar.", skippedNoData: 1, skippedExisting: 2, skippedCap: 0 });
    expect(a).toMatchObject({ tipo: "error", titulo: "Ninguna propiedad quedó lista para generar." });
    expect(a?.texto).toContain("2 ya tienen ese documento o están en proceso");
    expect(a?.texto).toContain("1 no tiene archivos cargados");
    expect(a?.verPlanes).toBeUndefined();
  });
  it("«Ver planes» solo cuando el plan es el problema: un archivo ajeno (403) no se arregla pagando", () => {
    expect(avisoDeLote(false, 402, { error: "Tu plan venció.", code: "sin_suscripcion" })?.verPlanes).toBe(true);
    expect(avisoDeLote(false, 403, { error: "Un archivo no pertenece a tu cuenta." })?.verPlanes).toBeUndefined();
  });
  it("una respuesta ilegible también se explica", () => {
    expect(avisoDeLote(false, 502, null)?.titulo).toMatch(/Inténtalo de nuevo/);
  });
});
