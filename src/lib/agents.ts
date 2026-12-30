export type AgentId =
  | "themis"
  | "chronos"
  | "metra"
  | "nomethes"
  | "hermes"
  | "logistes";

/** Agentes incluidos en todos los planes: los seis. Lo que acota el costo es el presupuesto de chat de cada plan (lib/uso-chat). */
export const INCLUDED_AGENT_IDS: AgentId[] = ["themis", "chronos", "metra", "nomethes", "hermes", "logistes"];

/** Interruptor de emergencia: un agente que esté aquí (y no arriba) se ve como «En preparación» y nadie puede usarlo. */
export const COMING_SOON_AGENT_IDS: AgentId[] = [];

export function isIncludedAgent(id: AgentId): boolean {
  return INCLUDED_AGENT_IDS.includes(id);
}

export function isComingSoonAgent(id: AgentId): boolean {
  return COMING_SOON_AGENT_IDS.includes(id);
}

export interface AgentDef {
  id: AgentId;
  name: string;
  title: string;
  description: string;
}

export const AGENTS: Record<AgentId, AgentDef> = {
  themis: {
    id: "themis",
    name: "Themis",
    title: "Asesora legal",
    description: "Ley 675, reglamento, asambleas, sanciones y contratos: te dice qué puedes hacer y con qué sustento.",
  },
  chronos: {
    id: "chronos",
    name: "Chronos",
    title: "Plazos y calendario",
    description: "Plazos legales, pólizas, asambleas y mantenimientos: te dice qué vence, cuándo y qué hacer antes.",
  },
  metra: {
    id: "metra",
    name: "Metra",
    title: "Finanzas",
    description: "Presupuesto, cuotas, cartera e intereses: hace las cuentas contigo y te muestra de dónde salen.",
  },
  nomethes: {
    id: "nomethes",
    name: "Nomethes",
    title: "Decisiones",
    description: "Compara cotizaciones y alternativas con criterios claros y te deja la propuesta lista para el consejo.",
  },
  hermes: {
    id: "hermes",
    name: "Hermes",
    title: "Comunicaciones",
    description: "Circulares, convocatorias, cartas de cobro y respuestas a PQRS, con el tono correcto y listas para enviar.",
  },
  logistes: {
    id: "logistes",
    name: "Logistes",
    title: "Operación y mantenimiento",
    description: "Mantenimientos, proveedores, seguridad y emergencias: qué revisar, cada cuánto y a quién exigírselo.",
  },
};

export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

export function isValidAgentId(id: string): id is AgentId {
  return id in AGENTS;
}
