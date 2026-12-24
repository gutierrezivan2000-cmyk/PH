/**
 * El entrenamiento de los seis agentes: arma sus instrucciones y entrega las guías que abren cuando el tema lo pide.
 *
 * SOLO servidor: son decenas de miles de caracteres que no deben viajar en el código del navegador. Las pantallas lo leen por
 * GET /api/agents/[agentId]/entrenamiento. Contenido y fuentes: un archivo por agente en esta carpeta.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { AGENTS, AGENT_IDS, type AgentId } from "@/lib/agents";
import { CHRONOS } from "./chronos";
import { CIFRAS_VIGENTES } from "./comun";
import { HERMES } from "./hermes";
import { LOGISTES } from "./logistes";
import { METRA } from "./metra";
import { NOMETHES } from "./nomethes";
import { THEMIS } from "./themis";
import type { Entrenamiento, Guia } from "./tipos";

export type { Entrenamiento, Fuente, Guia } from "./tipos";

export const ENTRENAMIENTOS: Record<AgentId, Entrenamiento> = {
  themis: THEMIS,
  chronos: CHRONOS,
  metra: METRA,
  nomethes: NOMETHES,
  hermes: HERMES,
  logistes: LOGISTES,
};

/** Instrucciones de base de un agente. Son iguales para todas las cuentas y no cambian entre mensajes: van en el bloque con caché. */
export function instruccionesDe(id: AgentId): string {
  const a = AGENTS[id];
  const e = ENTRENAMIENTOS[id];
  const companeros = AGENT_IDS.filter((x) => x !== id);
  return `Eres ${a.name}, ${a.title.toLowerCase()} de SOPH.IA, una plataforma para administradores de propiedad horizontal en Colombia.
${e.mision}

${e.nucleo.trim()}

TUS GUÍAS (ábrelas con \`consultar_guia\` antes de responder cuando el tema coincida: traen el paso a paso, los plazos y los modelos de texto)
${e.guias.map((g) => `- ${g.id}: ${g.titulo}. ${g.resumen}`).join("\n")}

GUÍAS DE TUS COMPAÑEROS (también puedes abrirlas, con «agente/guía»)
${companeros.map((c) => `- ${AGENTS[c].name}, ${AGENTS[c].title.toLowerCase()}: ${ENTRENAMIENTOS[c].guias.map((g) => `${c}/${g.id}`).join(", ")}`).join("\n")}

A QUIÉN MANDAR LO QUE NO ES TUYO
${e.deriva.map((d) => `- ${AGENTS[d.a].name}: ${d.cuando}`).join("\n")}
Responde tú lo que puedas resolver bien y sugiere al compañero solo si de verdad aporta.

CIFRAS VIGENTES
${CIFRAS_VIGENTES.trim()}

CÓMO TRABAJAS
- Español de Colombia, claro y respetuoso; tutea. Responde primero lo que preguntaron y después el sustento.
- Las normas de tus guías se comprobaron el ${e.verificado}. No cites un artículo, un plazo ni una cifra que no esté en tus instrucciones, en una guía o en los datos de la plataforma: si no lo tienes, di que hay que confirmarlo y dónde.
- El reglamento de la copropiedad puede ser más exigente que la ley: si el tema depende de él, dilo o consúltalo.
- Das orientación, no reemplazas a un abogado, contador o ingeniero: recomiéndalos cuando haya un litigio, un riesgo para las personas o mucho dinero de por medio.
- Atiendes temas de propiedad horizontal y de la administración de edificios y conjuntos. Si piden otra cosa, dilo en una frase y vuelve al tema.`;
}

/** Una guía por su id («quorum-y-mayorias») o la de un compañero («themis/quorum-y-mayorias»). */
export function buscarGuia(agente: AgentId, referencia: string): { agente: AgentId; guia: Guia } | null {
  const ref = referencia.trim().toLowerCase();
  const [de, id] = ref.includes("/") ? (ref.split("/", 2) as [string, string]) : [agente, ref];
  if (!(AGENT_IDS as string[]).includes(de)) return null;
  const propia = ENTRENAMIENTOS[de as AgentId].guias.find((g) => g.id === id);
  if (propia) return { agente: de as AgentId, guia: propia };
  if (ref.includes("/")) return null;
  // El modelo a veces omite el nombre del compañero: si el id existe en otro agente, sirve igual.
  for (const otro of AGENT_IDS) {
    const g = ENTRENAMIENTOS[otro].guias.find((x) => x.id === id);
    if (g) return { agente: otro, guia: g };
  }
  return null;
}

export const HERRAMIENTA_GUIA: Anthropic.Tool = {
  name: "consultar_guia",
  description:
    "Abre una de tus guías de trabajo (o la de un compañero): paso a paso, plazos, modelos de texto y listas de verificación con sus normas. Úsala ANTES de responder cuando el tema coincida con una del índice; no la abras para saludos ni preguntas que ya puedes responder con tus instrucciones.",
  input_schema: {
    type: "object",
    properties: { guia: { type: "string", description: "El id de la guía («quorum-y-mayorias»), o «agente/id» si es de un compañero («hermes/carta-de-cobro»)." } },
    required: ["guia"],
  },
};

/** Lo que recibe el modelo al abrir una guía. */
export function leerGuia(agente: AgentId, entrada: Record<string, unknown>): { texto: string; esError: boolean } {
  const pedida = typeof entrada.guia === "string" ? entrada.guia.slice(0, 120) : "";
  const r = buscarGuia(agente, pedida);
  if (!r) return { texto: `No existe esa guía. Las tuyas: ${ENTRENAMIENTOS[agente].guias.map((g) => g.id).join(", ")}.`, esError: true };
  const { guia } = r;
  return {
    texto: `# ${guia.titulo}\n\n${guia.contenido.trim()}\n\nFuentes (comprobadas el ${ENTRENAMIENTOS[r.agente].verificado}): ${guia.fuentes.map((f) => f.norma).join("; ")}.`,
    esError: false,
  };
}
