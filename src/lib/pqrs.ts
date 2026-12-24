/**
 * Plazo de respuesta de las PQRS (puro, con pruebas). Es una REFERENCIA para el administrador, no un término que la plataforma imponga:
 * se toma el general de la Ley 1755 de 2015 (quince días hábiles siguientes a la recepción). La Corte Constitucional admitió el derecho
 * de petición frente a copropiedades (T-333 de 2018, por el art. 32 de esa ley); el reglamento de cada una puede fijar un plazo menor.
 */
import { diasHabilesEntre, fechaEnBogota, sumarDiasHabiles } from "@/lib/dias-habiles";

export const TIPOS_DE_PQRS = ["peticion", "queja", "reclamo", "sugerencia"] as const;
export const ESTADOS_DE_PQRS = ["radicado", "en_proceso", "resuelto", "cerrado"] as const;
export const ESTADOS_ABIERTOS = ["radicado", "en_proceso"] as const;

export const DIAS_HABILES_DE_RESPUESTA = 15;
/** Desde cuántos días hábiles antes se marca «por vencer». */
const AVISO_PREVIO = 3;

export const NOTA_DEL_PLAZO =
  "Plazo de referencia: 15 días hábiles desde el día siguiente a la radicación, con los festivos de Colombia (término general de la Ley 1755 de 2015). " +
  "Si te piden documentos o información, la referencia es de 10. Tu reglamento puede fijar otro. Deja de correr cuando marcas la solicitud como resuelta o cerrada.";

export type PlazoDePqrs = {
  /** Último día (AAAA-MM-DD, Bogotá) para responder. */
  vence: string;
  /** Días hábiles que faltan (0 = hoy); negativo si ya venció. */
  diasHabiles: number;
  estado: "a_tiempo" | "por_vencer" | "vencida";
};

/** El plazo de una solicitud abierta; null si ya está resuelta o cerrada (no hay nada que vencer). */
export function plazoDePqrs(q: { status: string; createdAt: Date | string }, ahora: Date = new Date()): PlazoDePqrs | null {
  if (!(ESTADOS_ABIERTOS as readonly string[]).includes(q.status)) return null;
  const hoy = fechaEnBogota(ahora);
  const vence = sumarDiasHabiles(fechaEnBogota(new Date(q.createdAt)), DIAS_HABILES_DE_RESPUESTA);
  const diasHabiles = diasHabilesEntre(hoy, vence);
  return { vence, diasHabiles, estado: hoy > vence ? "vencida" : diasHabiles <= AVISO_PREVIO ? "por_vencer" : "a_tiempo" };
}

const fechaCorta = (fecha: string) =>
  new Date(`${fecha}T12:00:00-05:00`).toLocaleDateString("es-CO", { day: "numeric", month: "short", timeZone: "America/Bogota" });

/** «Vence en 4 días hábiles (15 ene)», «Vence hoy», «Venció hace 2 días hábiles (15 ene)». */
export function textoDelPlazo(p: PlazoDePqrs): string {
  const n = Math.abs(p.diasHabiles);
  const dias = `${n} ${n === 1 ? "día hábil" : "días hábiles"}`;
  if (p.estado === "vencida") return n === 0 ? `Venció el ${fechaCorta(p.vence)}` : `Venció hace ${dias} (${fechaCorta(p.vence)})`;
  return n === 0 ? "Vence hoy" : `Vence en ${dias} (${fechaCorta(p.vence)})`;
}
