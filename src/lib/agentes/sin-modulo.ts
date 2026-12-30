/**
 * Qué se dice cuando un módulo está cerrado para la cuenta. Desde que se abrieron todos, la razón casi siempre es el PLAN, no que falte
 * lanzarlo: un cliente Pro que preguntaba por su cartera oía «todavía no está disponible» y nadie le decía que existe en Business.
 */
import { MODO_DE_MODULO, type ComingSoonKey } from "@/lib/feature-flags";

/** Los módulos que exigen Business o Élite (los mismos de `modulosDeLaCuenta`). */
const DE_PLAN_SUPERIOR: Partial<Record<ComingSoonKey, string>> = { cartera: "Cartera", presupuesto: "Presupuesto", pqrs: "PQRS" };

/** El nombre del módulo si está cerrado por el plan; null si la razón es otra (sigue en piloto). */
const porPlan = (clave: ComingSoonKey): string | null => (MODO_DE_MODULO[clave] === "todos" ? DE_PLAN_SUPERIOR[clave] ?? null : null);

/** Para el agente: la razón y cómo contarla. */
export function sinModuloParaElAgente(clave: ComingSoonKey): string {
  const nombre = porPlan(clave);
  if (!nombre) return "Ese módulo no está disponible para esta cuenta todavía.";
  return (
    `El plan de esta cuenta no incluye ${nombre}: viene con los planes Business y Élite. Díselo así a la persona y cuéntale que puede cambiar ` +
    "de plan en «Suscripción», en el menú. No digas que llegará pronto ni que hay una falla. Mientras tanto, ayúdala con lo que te cuente o te adjunte."
  );
}

/** Para la persona (el resultado de una tarjeta que ya no se puede aprobar). */
export function sinModuloParaLaPersona(clave: ComingSoonKey): string {
  const nombre = porPlan(clave);
  return nombre ? `${nombre} viene con los planes Business y Élite. Cambia de plan en Suscripción para usarlo.` : "Esa acción no está disponible para esta cuenta.";
}

/** La línea del contexto que le dice al agente, de entrada, qué no cubre el plan. "" si lo cubre todo. */
export function modulosFueraDelPlan(visibles: Record<ComingSoonKey, boolean>): string {
  const cerrados = (Object.keys(DE_PLAN_SUPERIOR) as ComingSoonKey[]).filter((k) => !visibles[k]).map(porPlan).filter((n): n is string => n !== null);
  if (cerrados.length === 0) return "";
  return `## Lo que el plan de esta cuenta no incluye\n${cerrados.join(", ")}: ${cerrados.length === 1 ? "viene" : "vienen"} con los planes Business y Élite. Si te preguntan por esos datos, dilo así y cuenta que se cambia de plan en «Suscripción»; no digas que llegará pronto.`;
}
