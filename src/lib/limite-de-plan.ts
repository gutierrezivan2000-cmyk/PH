/**
 * Cuando el servidor dice «no» por el plan (sin suscripción, sin cupo, tope de copropiedades), la pantalla ofrece «Ver planes» junto al
 * mensaje. Antes solo decía «Elige un plan en Suscripción» y había que ir a buscarla.
 *
 * Puro: lo usan las rutas (para marcar la respuesta) y las pantallas (para reconocerla).
 */
export const CODIGO_LIMITE_DE_PLAN = "limite_plan";

const CODIGOS_DE_PLAN = new Set([CODIGO_LIMITE_DE_PLAN, "property_limit", "subscription_required", "sin_suscripcion", "plan_upgrade"]);

export const VER_PLANES = { etiqueta: "Ver planes", href: "/dashboard/suscripcion" } as const;

/** El cuerpo de una respuesta de error (o un `ErrorApi`) que se arregla cambiando o renovando el plan. */
export function esLimiteDePlan(cuerpo: unknown): boolean {
  const codigo = cuerpo && typeof cuerpo === "object" ? (cuerpo as { code?: unknown }).code : undefined;
  return typeof codigo === "string" && CODIGOS_DE_PLAN.has(codigo);
}

export type UsoDelPlan = {
  planStatus?: string;
  monthlyGenerations?: number;
  dailyGenerations?: number;
  limits?: { generationsPerDay?: number; generationsPerMonth?: number } | null;
};

/** Estados en los que `checkSubscriptionAccess` no deja generar. */
const SIN_ACCESO: Record<string, string> = {
  trial_expired: "Tu prueba gratis terminó. Elige un plan para seguir generando documentos.",
  expired: "Tu plan venció. Renuévalo para seguir generando documentos.",
  canceled: "Tu suscripción está cancelada. Reactívala para seguir generando documentos.",
  past_due: "Tu último pago no se pudo procesar. Actualízalo para seguir generando documentos.",
  inactive: "Tu suscripción no está activa. Elige un plan para seguir generando documentos.",
  none: "Necesitas un plan para generar documentos.",
};

/** Con `beta` y `testing` no hay topes, y ante un estado desconocido decide el servidor. */
const CON_TOPES = new Set(["active", "grace", "trialing"]);

/**
 * ¿La cuenta ya no puede generar? Con lo que devuelve /api/usage, para decirlo ANTES de subir los archivos: antes se subían 200 MB de
 * audio y solo entonces llegaba el «no». Null si se puede (o si no se sabe: el servidor vuelve a comprobarlo).
 */
export function bloqueoPorUso(uso: UsoDelPlan | null | undefined): string | null {
  if (!uso) return null;
  const estado = uso.planStatus ?? "";
  if (SIN_ACCESO[estado]) return SIN_ACCESO[estado];
  if (!CON_TOPES.has(estado)) return null;
  const mes = uso.limits?.generationsPerMonth;
  const dia = uso.limits?.generationsPerDay;
  const usadoMes = uso.monthlyGenerations ?? 0;
  const usadoDia = uso.dailyGenerations ?? 0;
  const prueba = estado === "trialing";
  if (typeof mes === "number" && usadoMes >= mes) {
    return prueba
      ? `Ya usaste las ${mes} generaciones de tu prueba gratis. Elige un plan para seguir.`
      : `Ya usaste las ${mes} generaciones de este mes. Se renuevan el primero del próximo mes, o puedes subir de plan.`;
  }
  if (typeof dia === "number" && usadoDia >= dia) {
    return `Ya usaste las ${dia} generaciones de hoy. Vuelve mañana${prueba ? " o elige un plan" : " o sube de plan"}.`;
  }
  return null;
}
