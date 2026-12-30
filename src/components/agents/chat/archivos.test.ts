import { describe, expect, it } from "vitest";
import { revisarArchivos } from "./archivos";

const f = (name: string, mb = 0.1, type = "") => { const a = new File(["x"], name, { type }); Object.defineProperty(a, "size", { value: Math.round(mb * 1024 * 1024) }); return a; };

describe("revisarArchivos", () => {
  it("acepta lo que el agente sabe leer, aunque el navegador no diga el tipo", () => {
    expect(revisarArchivos([f("acta.pdf"), f("cuotas.xlsx"), f("nota.m4a"), f("foto.jpg", 2, "image/jpeg")], 0)).toMatchObject({ validos: { length: 4 }, avisos: [] });
  });
  it("dice por qué no entra cada uno", () => {
    const { validos, avisos } = revisarArchivos([f("viejo.doc"), f("foto.heic", 1, "image/heic"), f("grande.png", 6, "image/png"), f("asamblea.mp3", 40), f("plano.pdf", 12), f("nada.txt", 0)], 0);
    expect(validos).toEqual([]);
    expect(avisos.map((a) => a.split(":")[0])).toEqual(["viejo.doc", "foto.heic", "grande.png", "asamblea.mp3", "plano.pdf", "nada.txt"]);
    expect(avisos[3]).toContain("Reuniones");
  });
  it("respeta el tope contando los que ya estaban", () => {
    const { validos, avisos } = revisarArchivos([f("a.pdf"), f("b.pdf"), f("c.pdf")], 3);
    expect(validos).toHaveLength(2);
    expect(avisos).toEqual(["Puedes mandar hasta 5 archivos por mensaje."]);
  });
});
