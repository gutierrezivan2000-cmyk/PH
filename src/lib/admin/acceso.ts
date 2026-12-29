/** Reglas puras de «dar acceso»: qué plan, por cuántos días y hasta cuándo queda (ver identidad.ts). */
import { normalizePlanId } from "@/lib/plan";

export const PLANES_DE_ACCESO = ["pro", "business", "elite"] as const;
export type PlanDeAcceso = (typeof PLANES_DE_ACCESO)[number];
export const DIAS_MAXIMOS_DE_ACCESO = 365;

export type AccesoPedido = { planId: PlanDeAcceso; dias: number };

export function validarAcceso(entrada: unknown): { ok: true; acceso: AccesoPedido } | { ok: false; error: string } {
  const o = (entrada && typeof entrada === "object" ? entrada : {}) as Record<string, unknown>;
  const planId = o.planId;
  if (typeof planId !== "string" || !(PLANES_DE_ACCESO as readonly string[]).includes(planId)) {
    return { ok: false, error: `Plan inválido. Usa ${PLANES_DE_ACCESO.join(", ")}.` };
  }
  const dias = Number(o.dias);
  if (!Number.isInteger(dias) || dias < 1 || dias > DIAS_MAXIMOS_DE_ACCESO) {
    return { ok: false, error: `Los días deben ser un número entero entre 1 y ${DIAS_MAXIMOS_DE_ACCESO}.` };
  }
  return { ok: true, acceso: { planId: planId as PlanDeAcceso, dias } };
}

export function finDeAcceso(desde: Date, dias: number): Date {
  return new Date(desde.getTime() + dias * 24 * 60 * 60 * 1000);
}

export type VigenciaAnterior = { planId?: string | null; status?: string | null; currentPeriodStart?: Date | null; currentPeriodEnd?: Date | null } | null;

/**
 * Hasta cuándo queda la cuenta después de darle acceso. Es una cortesía: suma, nunca quita. Antes el periodo se reemplazaba por «hoy más N
 * días», así que darle 10 días a un cliente con 25 pagados le quitaba 15.
 *  - Mismo plan todavía vigente: los días se suman al final del que está corriendo (como al renovar, ver pagos-suscripcion).
 *  - Otro plan con días por delante, la prueba gratis o una suscripción cancelada antes de su fecha: hoy más N días, pero nunca antes de
 *    la fecha que ya tenía.
 *  - Activo sin fecha de fin (cuentas antiguas que no vencen): sigue sin vencer.
 *  - Sin nada vigente: hoy más N días.
 */
export function periodoDeAcceso(anterior: VigenciaAnterior, { planId, dias }: AccesoPedido, ahora: Date): { currentPeriodStart: Date; currentPeriodEnd: Date | null } {
  const desdeHoy = finDeAcceso(ahora, dias);
  const activo = anterior?.status === "active";
  const fin = anterior?.currentPeriodEnd ?? null;
  if (activo && !fin) return { currentPeriodStart: anterior?.currentPeriodStart ?? ahora, currentPeriodEnd: null };
  if (!fin || fin <= ahora) return { currentPeriodStart: ahora, currentPeriodEnd: desdeHoy };
  if (activo && normalizePlanId(anterior?.planId) === planId) {
    return { currentPeriodStart: anterior?.currentPeriodStart ?? ahora, currentPeriodEnd: finDeAcceso(fin, dias) };
  }
  return { currentPeriodStart: ahora, currentPeriodEnd: fin > desdeHoy ? fin : desdeHoy };
}
