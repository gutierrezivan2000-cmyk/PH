import {
  Scale,
  Clock,
  BarChart3,
  Lightbulb,
  Send,
  Calculator,
} from "lucide-react";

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
  icon: typeof Scale;
  color: string;
  gradient: string;
  bg: string;
}

export const AGENTS: Record<AgentId, AgentDef> = {
  themis: {
    id: "themis",
    name: "Themis",
    title: "Asesora legal",
    description: "Ley 675, reglamento, asambleas, sanciones y contratos: te dice qué puedes hacer y con qué sustento.",
    icon: Scale,
    color: "text-violet-600 dark:text-violet-400",
    gradient: "from-violet-600 to-purple-600",
    bg: "bg-violet-50 dark:bg-violet-500/10",
  },
  chronos: {
    id: "chronos",
    name: "Chronos",
    title: "Plazos y calendario",
    description: "Plazos legales, pólizas, asambleas y mantenimientos: te dice qué vence, cuándo y qué hacer antes.",
    icon: Clock,
    color: "text-blue-600 dark:text-blue-400",
    gradient: "from-blue-600 to-cyan-600",
    bg: "bg-blue-50 dark:bg-blue-500/10",
  },
  metra: {
    id: "metra",
    name: "Metra",
    title: "Finanzas",
    description: "Presupuesto, cuotas, cartera e intereses: hace las cuentas contigo y te muestra de dónde salen.",
    icon: BarChart3,
    color: "text-emerald-600 dark:text-emerald-400",
    gradient: "from-emerald-600 to-teal-600",
    bg: "bg-emerald-50 dark:bg-emerald-500/10",
  },
  nomethes: {
    id: "nomethes",
    name: "Nomethes",
    title: "Decisiones",
    description: "Compara cotizaciones y alternativas con criterios claros y te deja la propuesta lista para el consejo.",
    icon: Lightbulb,
    color: "text-amber-600 dark:text-amber-400",
    gradient: "from-amber-600 to-orange-600",
    bg: "bg-amber-50 dark:bg-amber-500/10",
  },
  hermes: {
    id: "hermes",
    name: "Hermes",
    title: "Comunicaciones",
    description: "Circulares, convocatorias, cartas de cobro y respuestas a PQRS, con el tono correcto y listas para enviar.",
    icon: Send,
    color: "text-rose-600 dark:text-rose-400",
    gradient: "from-rose-600 to-pink-600",
    bg: "bg-rose-50 dark:bg-rose-500/10",
  },
  logistes: {
    id: "logistes",
    name: "Logistes",
    title: "Operación y mantenimiento",
    description: "Mantenimientos, proveedores, seguridad y emergencias: qué revisar, cada cuánto y a quién exigírselo.",
    icon: Calculator,
    color: "text-indigo-600 dark:text-indigo-400",
    gradient: "from-indigo-600 to-blue-600",
    bg: "bg-indigo-50 dark:bg-indigo-500/10",
  },
};

export const AGENT_IDS = Object.keys(AGENTS) as AgentId[];

export function isValidAgentId(id: string): id is AgentId {
  return id in AGENTS;
}
