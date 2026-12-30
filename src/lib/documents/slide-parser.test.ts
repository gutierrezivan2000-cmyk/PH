import { describe, expect, it } from "vitest";
import { generatePptx } from "./pptx-generator";
import { parseMarkdownToSlides, type SlideData } from "./slide-parser";

const palabras = (t: string) => t.split(/\s+/).filter(Boolean);
const dicho = (s: SlideData[]) => s.flatMap((d) => [d.title, ...(d.renglones ?? []).map((r) => r.texto), ...(d.tabla ?? []).flat()]).join(" ");

const LARGO = Array.from({ length: 60 }, (_, i) => `Frase número ${i + 1} sobre el mantenimiento del edificio y sus costos.`).join(" ");
const INFORME = `# INFORME DE GESTIÓN

Texto de entrada antes de las secciones.

## 1. Mantenimiento
${LARGO}

### Ascensores
${Array.from({ length: 23 }, (_, i) => `- Punto ${i + 1} revisado`).join("\n")}

## 2. Finanzas
| Rubro | Valor |
|---|---|
${Array.from({ length: 21 }, (_, i) => `| Rubro ${i + 1} | $${i + 1}.000.000 |`).join("\n")}
`;

describe("del informe a las diapositivas", () => {
  const { slides } = parseMarkdownToSlides(INFORME, "Los Cedros", "Diciembre 2026");

  it("no se pierde ni una palabra", () => {
    const todo = new Set(palabras(dicho(slides)));
    for (const p of [...palabras(LARGO), "entrada", "Ascensores", "$21.000.000"]) expect(todo.has(p), p).toBe(true);
    for (let i = 1; i <= 23; i++) expect(dicho(slides)).toContain(`Punto ${i} revisado`);
  });
  it("lo que no cabe sigue en otra con el mismo título, numerada", () => {
    const m = slides.filter((s) => s.title === "1. Mantenimiento");
    expect(m.length).toBeGreaterThan(2);
    expect(m.map((s) => s.parte)).toEqual(m.map((_, i) => `${i + 1} de ${m.length}`));
    for (const s of m) expect(s.renglones!.at(-1)!.tipo).not.toBe("subtitulo");
  });
  it("las tablas siguen siendo tablas y repiten el encabezado", () => {
    const t = slides.filter((s) => s.tabla);
    expect(t).toHaveLength(3);
    for (const s of t) expect(s.tabla![0]).toEqual(["Rubro", "Valor"]);
    expect(t.reduce((n, s) => n + s.tabla!.length - 1, 0)).toBe(21);
  });
  it("sin títulos, sale igual", () => {
    expect(parseMarkdownToSlides("Todo en orden este mes.", "X", "Y").slides).toEqual([{ title: "Resumen de gestión", renglones: [{ tipo: "parrafo", texto: "Todo en orden este mes." }] }]);
    expect(parseMarkdownToSlides("", "X", "Y").slides).toEqual([]);
  });
  it("se puede abrir: es un .pptx con una hoja por diapositiva y la portada", async () => {
    const b = await generatePptx(parseMarkdownToSlides(INFORME, "Los Cedros", "Diciembre 2026"), { color: "#FFE066", empresa: "Gestión & Cía" });
    expect(b.subarray(0, 2).toString()).toBe("PK");
    expect(new Set(b.toString("latin1").match(/ppt\/slides\/slide\d+\.xml/g)).size).toBe(slides.length + 1);
  });
});
