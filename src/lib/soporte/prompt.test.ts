import { describe, expect, it } from "vitest";
import { AGENTS, INCLUDED_AGENT_IDS } from "@/lib/agents";
import { PLANES_PUBLICOS } from "@/lib/planes-publicos";
import { trozosConEnlaces } from "@/lib/enlaces-en-texto";
import { comoHablarConAlguien, limpiarRespuesta, promptDeSoporte, whatsappDeSoporte } from "./prompt";

const WA = "https://wa.me/573001112233";

describe("lo que sabe el chat de soporte", () => {
  const prompt = promptDeSoporte(null);

  it("conoce los seis agentes incluidos y no dice que ninguno sea «próximamente»", () => {
    for (const id of INCLUDED_AGENT_IDS) expect(prompt).toContain(AGENTS[id].name);
    expect(prompt).not.toMatch(/pr[oó]ximamente/i);
  });

  it("conoce todas las pantallas y los planes con su precio real", () => {
    for (const m of ["Reuniones", "Cartera", "Presupuesto", "PQRS", "Comunicados", "Asambleas", "Certificados", "Residentes", "Documentos", "Agentes", "Crear informe o acta", "Bitácora"]) expect(prompt).toContain(`- ${m}:`);
    for (const p of PLANES_PUBLICOS) expect(prompt).toContain(p.cop.toLocaleString("es-CO"));
  });

  it("sin WhatsApp configurado (o con el de ejemplo) manda al ticket y al correo, y no da ningún enlace", () => {
    expect(prompt).toContain("soporte@sophiagrouph.com");
    expect(prompt).toContain("Nuevo ticket");
    expect(prompt).not.toMatch(/https?:|wa\.me|placeholder/i);
    for (const malo of [undefined, "", "https://wa.me/message/PLACEHOLDER", "http://wa.me/57", "https://otro.example/57", "no es url"]) expect(whatsappDeSoporte(malo), String(malo)).toBeNull();
    expect(whatsappDeSoporte(WA)).toBe(WA);
    expect(comoHablarConAlguien(WA)).toContain(WA);
  });

  it("un número de WhatsApp inventado por el modelo no llega a la persona; el nuestro sí", () => {
    expect(limpiarRespuesta("Escribe a https://wa.me/573009998877.", null)).toBe("Escribe a soporte@sophiagrouph.com.");
    expect(limpiarRespuesta(`Escribe a ${WA}.`, WA)).toBe(`Escribe a ${WA}.`);
    expect(limpiarRespuesta("Escribe a https://wa.me/573009998877", WA)).toBe("Escribe a soporte@sophiagrouph.com");
  });
});

describe("enlaces en la respuesta", () => {
  it("reconoce direcciones, correos y pantallas propias, sin el punto de la frase", () => {
    expect(trozosConEnlaces(`Escribe a ${WA}. O a soporte@sophiagrouph.com, o ve a /dashboard/configuracion#cfg-soporte.`)).toEqual([
      { tipo: "texto", texto: "Escribe a " },
      { tipo: "enlace", texto: WA, href: WA, externo: true },
      { tipo: "texto", texto: ". O a " },
      { tipo: "enlace", texto: "soporte@sophiagrouph.com", href: "mailto:soporte@sophiagrouph.com", externo: false },
      { tipo: "texto", texto: ", o ve a " },
      { tipo: "enlace", texto: "/dashboard/configuracion#cfg-soporte", href: "/dashboard/configuracion#cfg-soporte", externo: false },
      { tipo: "texto", texto: "." },
    ]);
  });

  it("lo que no es un enlace seguro se queda como texto", () => {
    for (const t of ["javascript:alert(1)", "http://sin-cifrar.example", "Hola", "//dashboard/x"]) {
      expect(trozosConEnlaces(t).every((x) => x.tipo === "texto"), t).toBe(true);
    }
  });
});
