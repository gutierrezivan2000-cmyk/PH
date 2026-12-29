import { describe, expect, it } from "vitest";
import { destinoDeObligacion as d } from "./destino-de-obligacion";

describe("destinoDeObligacion", () => {
  it("lleva a la pantalla donde la obligación se cierra", () => {
    expect(d({ category: "asamblea", key: "x", title: "Publicar acta de la asamblea" })).toEqual({ ruta: "/dashboard/asambleas", accion: "Publicar", modulo: "asambleas" });
    expect(d({ category: "asamblea", key: "x", title: "Enviar convocatoria" })?.accion).toBe("Convocar");
    expect(d({ category: "asamblea", key: "x", title: "Vence el plazo para impugnar" })?.accion).toBe("Revisar");
    expect(d({ category: "legal", key: "asamblea-ordinaria-2027", title: "Asamblea ordinaria" })?.ruta).toBe("/dashboard/asambleas");
    expect(d({ category: "informe", key: "informe-2026-12", title: "Informe" })?.ruta).toBe("/dashboard/generar");
    expect(d({ category: "finanzas", key: "p", title: "Preparar presupuesto" })?.modulo).toBe("presupuesto");
  });
  it("no inventa un destino para lo que se hace fuera de la app", () => {
    for (const category of ["mantenimiento", "poliza", "sgsst", "custom", "legal"]) expect(d({ category, key: "k", title: "t" })).toBeNull();
  });
});
