import { describe, expect, it } from "vitest";
import { bloquesATexto, markdownABloques, sinMarcas } from "./markdown-a-bloques";

const RESPUESTA = `Necesitas **más de la mitad** (Ley 675, *art. 45*).

## Mayorías

| Decisión | Mayoría |
|---|:---:|
| **Reforma** | 70 % |

1. Confirma los coeficientes.
2. Cita la \`segunda\` convocatoria.

---
Más en [la norma](https://www.funcionpublica.gov.co/x).`;

describe("markdownABloques", () => {
  it("separa títulos, tablas, puntos y párrafos, sin marcas", () => {
    expect(markdownABloques(RESPUESTA)).toEqual([
      { tipo: "parrafo", texto: "Necesitas más de la mitad (Ley 675, art. 45)." },
      { tipo: "titulo", nivel: 2, texto: "Mayorías" },
      { tipo: "tabla", filas: [["Decisión", "Mayoría"], ["Reforma", "70 %"]] },
      { tipo: "punto", marca: "1.", texto: "Confirma los coeficientes." },
      { tipo: "punto", marca: "2.", texto: "Cita la segunda convocatoria." },
      { tipo: "parrafo", texto: "Más en la norma (https://www.funcionpublica.gov.co/x)." },
    ]);
  });
  it("no toca lo que no es formato", () => {
    for (const t of ["5 * 3 = 15 y 2 * 4", "archivo_final_v2.pdf", "A | B sin tabla", "Saldo: $1.250.000"]) expect(sinMarcas(t)).toBe(t);
    expect(markdownABloques("A | B sin tabla")).toEqual([{ tipo: "parrafo", texto: "A | B sin tabla" }]);
  });
  it("en texto plano los puntos van seguidos y lo demás separado", () => {
    expect(bloquesATexto(markdownABloques("Hola\n- uno\n- dos\n\nFin"))).toBe("Hola\n\n• uno\n• dos\n\nFin");
  });
});
