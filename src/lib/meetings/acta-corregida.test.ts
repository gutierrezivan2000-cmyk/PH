import { describe, expect, it } from "vitest";
import { carasDelActa, pendientesGuardadosTrasCorregir, pendientesTrasCorregir, textoParaCorregir } from "./acta-corregida";

const TABLA = ["| Asunto | Resultado | Minuto |", "|---|---|---|", "| Cuota | Aprobada | [[t=00:41:05]] |"].join("\n");

describe("corregir el acta de una reunión", () => {
  it("de la corrección salen las dos caras: con los minutos para Reuniones y limpia para el documento", () => {
    const { conMarcadores, limpia } = carasDelActa(`Se aprobó la cuota de Gómez & Cía [[D1]] [[t=00:41:05]].\n\n${TABLA}\n\nFin`);
    expect(conMarcadores).toContain("[[t=00:41:05]]");
    expect(conMarcadores).toContain("Gómez &amp; Cía"); // la vista guarda el texto escapado
    expect(limpia).not.toContain("[[");
    expect(limpia).toContain("Gómez & Cía");
    // La columna «Minuto» solo tiene sentido en la app: en el documento quedaría vacía.
    expect(limpia).toContain("| Asunto | Resultado |\n| --- | --- |\n| Cuota | Aprobada |");
  });

  it("la IA recibe el texto con sus signos normales", () => {
    expect(textoParaCorregir("Gómez &amp; Cía &lt;NIT&gt; [[D1]]")).toBe("Gómez & Cía <NIT> [[D1]]");
  });

  const PREVIOS = [
    "La sección 1 («Cartera») tiene 2 datos por completar.",
    "No se pudo identificar a los asistentes: complétalos antes de firmar.",
    "La decisión D2 no quedó desarrollada en el texto de la reunión: aparece en el cuadro de decisiones. Revísala.",
  ];

  it("al completar los datos, sus avisos desaparecen y los demás quedan", () => {
    expect(pendientesTrasCorregir(PREVIOS, "Lugar: salón comunal")).toEqual([PREVIOS[2]]);
  });

  it("si todavía faltan datos, dice cuántos (y no se acumulan avisos al corregir otra vez)", () => {
    const una = pendientesTrasCorregir(PREVIOS, "Lugar: [PENDIENTE DE COMPLETAR]\nHora: [PENDIENTE DE COMPLETAR]");
    expect(una).toEqual(["El acta todavía tiene 2 datos por completar.", PREVIOS[2]]);
    expect(pendientesTrasCorregir(una, "Hora: [PENDIENTE DE COMPLETAR]")).toEqual(["El acta todavía tiene un dato por completar.", PREVIOS[2]]);
  });

  it("un JSON dañado no impide guardar", () => {
    expect(pendientesGuardadosTrasCorregir("{", "listo")).toBe("[]");
    expect(JSON.parse(pendientesGuardadosTrasCorregir(JSON.stringify(PREVIOS), "listo"))).toEqual([PREVIOS[2]]);
  });
});
