import { describe, expect, it } from "vitest";
import { AGENT_IDS, type AgentId } from "@/lib/agents";
import { SUGERENCIAS } from "@/lib/agent-sugerencias";
import { elegirAgente } from "./enrutar";

describe("elegirAgente: un solo cuadro para pedir cualquier cosa", () => {
  const casos: [string, AgentId][] = [
    ["¿Qué quórum necesito para la asamblea ordinaria?", "themis"],
    ["puedo multar a un residente por ruido?", "themis"],
    ["¿Cuándo vence la póliza de zonas comunes?", "chronos"],
    ["ármame el calendario de obligaciones del año", "chronos"],
    ["¿Quién debe más en Los Pinos?", "metra"],
    ["calcula la cuota de administración con el presupuesto nuevo", "metra"],
    ["compara estas tres cotizaciones de impermeabilización", "nomethes"],
    ["¿conviene cambiar de proveedor de vigilancia?", "nomethes"],
    ["redacta una carta de cobro para el apto 502", "hermes"],
    ["Escribe un comunicado por corte de agua", "hermes"],
    ["responde la queja por ruido del apartamento 301", "hermes"],
    ["Avísales a los residentes que el sábado no hay agua por lavado de tanques", "hermes"],
    ["informa que mañana vienen a revisar el ascensor", "hermes"],
    ["plan de mantenimiento de ascensores y bombas", "logistes"],
    ["hay una fuga en el tanque, ¿qué hago?", "logistes"],
  ];
  it.each(casos)("«%s» → %s", (texto, agente) => {
    expect(elegirAgente(texto)).toEqual({ agente, seguro: true });
  });

  it("sin pistas responde Themis, pero avisa que no está seguro", () => {
    expect(elegirAgente("hola")).toEqual({ agente: "themis", seguro: false });
    expect(elegirAgente("")).toEqual({ agente: "themis", seguro: false });
  });

  it("manda la mayoría de las sugerencias de cada agente a ese mismo agente", () => {
    for (const id of AGENT_IDS) {
      const propias = SUGERENCIAS[id].filter((s) => elegirAgente(s.prompt).agente === id).length;
      expect(propias, id).toBeGreaterThanOrEqual(Math.ceil(SUGERENCIAS[id].length / 2));
    }
  });
});
