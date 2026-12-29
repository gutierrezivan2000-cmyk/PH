import { describe, expect, it } from "vitest";
import { textoParaPdf } from "./pdf-texto";

describe("textoParaPdf", () => {
  it("el español, los pesos y las comillas pasan intactos", () => {
    const t = "¿Qué mayoría pide el artículo 46? «70 %» de los coeficientes: $1.250.000 — según la Ley 675… “sí”, 3 × 2 = 6 €";
    expect(textoParaPdf(t)).toBe(t);
  });
  it("un símbolo que la fuente no tiene se escribe con su equivalente y no se cambia por una letra", () => {
    expect(textoParaPdf("mayoría ≥ 70 % y quórum ≤ 51 %")).toBe("mayoría >= 70 % y quórum <= 51 %");
    expect(textoParaPdf("Acta → firma")).toBe("Acta -> firma");
  });
  it("los emojis se quitan sin dejar huecos, y los que dicen algo se escriben", () => {
    expect(textoParaPdf("🏢 Los Pinos 👍 listo")).toBe("Los Pinos listo");
    expect(textoParaPdf("Póliza vigente: ✅\n⚠️ Extintores vencidos")).toBe("Póliza vigente: Sí\nAtención: Extintores vencidos");
  });
  it("une los acentos sueltos, normaliza los espacios raros y conserva los renglones", () => {
    expect(textoParaPdf("asamble\u0301a\r\n5:00\u202fp.\u00a0m.")).toBe("asambléa\n5:00 p.\u00a0m.");
  });
});
