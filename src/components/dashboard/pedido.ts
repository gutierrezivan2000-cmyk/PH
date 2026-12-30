import type { AgentId } from "@/lib/agents";

/**
 * Relevo de un pedido escrito fuera del chat (Inicio, buscador) al chat del agente, que lo envía al abrirse.
 *
 * Va por sessionStorage y no por la URL A PROPÓSITO: con `?enviar=1` cualquier enlace ajeno podría hacer que la cuenta de alguien
 * le mandara un mensaje a un agente. Lo que llega por `?pregunta=` solo se deja escrito.
 */
const CLAVE = "sophia-pedido";
const VIGENCIA_MS = 60_000;
export const EVENTO_PEDIDO = "sophia-pedido";

export function dejarPedido(agente: AgentId, texto: string): void {
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify({ agente, texto, t: Date.now() }));
    // Si el chat de ese agente ya está abierto no hay navegación que lo despierte: se le avisa.
    window.dispatchEvent(new Event(EVENTO_PEDIDO));
  } catch {
    /* sin almacenamiento: el chat se abre vacío y la persona vuelve a escribir */
  }
}

/** Lo que haya para este agente, una sola vez (se borra al leerlo). */
export function tomarPedido(agente: string): string | null {
  try {
    const crudo = sessionStorage.getItem(CLAVE);
    if (!crudo) return null;
    const p = JSON.parse(crudo) as { agente?: string; texto?: unknown; t?: number };
    if (p.agente !== agente) return null;
    sessionStorage.removeItem(CLAVE);
    return typeof p.texto === "string" && p.texto.trim() && Date.now() - (p.t ?? 0) < VIGENCIA_MS ? p.texto : null;
  } catch {
    return null;
  }
}
