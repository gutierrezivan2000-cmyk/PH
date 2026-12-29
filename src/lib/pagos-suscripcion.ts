/**
 * El pago de un plan (administrador → cuenta de ePayco de SOPH.IA): el ÚNICO sitio que activa o extiende una suscripción.
 *
 * Llegan aquí tres caminos con los MISMOS datos, los que ePayco responde al consultarle la transacción (nunca los del navegador ni los
 * del aviso, que no trae firmados ni el estado ni la factura):
 *   - el aviso de ePayco (/api/epayco/confirmation);
 *   - la pantalla a la que vuelve la persona (/api/epayco/verificar), por si el aviso no llega o tarda. Sin este respaldo, un aviso
 *     perdido dejaba a alguien que ya pagó sin su plan;
 *   - la conciliación de cada 15 minutos (/api/cron/reconcile-payments), para el PSE o el efectivo que se aprueba horas después,
 *     cuando la persona ya no está mirando ninguna pantalla.
 *
 * Reglas: una orden se cobra UNA vez (se reclama con una actualización condicionada en la misma transacción que toca la suscripción),
 * una referencia de ePayco cierra una sola orden (índice único), el valor y la moneda son los de la orden, y nada pagado se pierde:
 * lo que quedaba del periodo anterior se suma al nuevo.
 */
import { PLANS } from "@/lib/epayco";
import { normalizePlanId, type CanonicalPlan } from "@/lib/plan";

export type ResultadoDePago = "activada" | "ya_aplicada" | "rechazada" | "pendiente" | "prueba" | "sin_orden" | "ajena" | "monto_distinto" | "referencia_usada";

const DIA = 86_400_000;
/** Códigos de ePayco que cierran un intento sin cobro: rechazada, fallida, reversada, expirada, abandonada y cancelada. */
const CODIGOS_SIN_COBRO = new Set(["2", "4", "6", "9", "10", "11"]);
/** Hasta cuándo se espera un pago en proceso (el efectivo tarda días en pagarse y en confirmarse). */
const DIAS_EN_PROCESO = 10;
/** Una orden de la que nunca se supo nada es, casi siempre, alguien que abrió el pago y lo cerró: se pregunta por ella solo tres días. */
const DIAS_SIN_NOTICIA = 3;
const texto = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

/** Un mes después, sin saltarse meses cortos: el 31 de enero más un mes es el 28 (o 29) de febrero, no el 3 de marzo. */
export function unMesDespues(f: Date): Date {
  const r = new Date(f);
  const dia = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + 1);
  r.setUTCDate(Math.min(dia, new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate()));
  return r;
}

/**
 * Hasta cuándo va el plan recién pagado.
 *  - Renovar el mismo plan antes de que venza: el mes se suma al final del que está corriendo.
 *  - Cambiar de plan con días pagados por delante: esos días se convierten, por su valor, en días del plan nuevo.
 *  - En cualquier otro caso (prueba, vencido, gracia): un mes desde hoy.
 */
export function finDelPeriodo(
  anterior: { status?: string | null; planId?: string | null; currentPeriodEnd?: Date | null } | null,
  plan: CanonicalPlan,
  ahora: Date,
): Date {
  const fin = anterior?.currentPeriodEnd ? new Date(anterior.currentPeriodEnd) : null;
  const planAnterior = normalizePlanId(anterior?.planId);
  if (anterior?.status !== "active" || !fin || !planAnterior || fin.getTime() <= ahora.getTime()) return unMesDespues(ahora);
  if (planAnterior === plan) return unMesDespues(fin);
  const dias = (fin.getTime() - ahora.getTime()) / DIA;
  const equivalentes = Math.floor(dias * (PLANS[planAnterior].amount / PLANS[plan].amount));
  return new Date(unMesDespues(ahora).getTime() + equivalentes * DIA);
}

/**
 * Aplica a su orden lo que ePayco respondió sobre una transacción.
 * `soloDe`: exige que la orden sea de esa cuenta (cuando quien pregunta es una persona con sesión y no ePayco).
 */
export async function aplicarPagoDeSuscripcion(
  datos: Record<string, unknown>,
  opciones: { soloDe?: string; ahora?: Date } = {},
): Promise<ResultadoDePago> {
  const { db } = await import("@/lib/db");
  const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
  await ensureAdminSchema().catch(() => {});

  // Una transacción hecha en OTRO comercio con nuestra misma factura no nos ha pagado nada.
  const comercio = texto(datos.x_cust_id_cliente);
  const nuestro = texto(process.env.EPAYCO_P_CUST_ID);
  if (!nuestro || (comercio && comercio !== nuestro) || (opciones.soloDe && !comercio)) return "ajena";

  const factura = texto(datos.x_id_invoice);
  const orden = factura ? await db.pendingOrder.findUnique({ where: { ref: factura } }) : null;
  if (!orden || (opciones.soloDe && orden.userId !== opciones.soloDe)) {
    console.error("[pagos-suscripcion] transacción sin orden: no se activa nada; revisar a mano", { factura, ref: texto(datos.x_ref_payco) });
    return "sin_orden";
  }
  if (orden.status === "completed") return "ya_aplicada";

  const ref = texto(datos.x_ref_payco);
  const codigo = texto(datos.x_cod_response) || texto(datos.x_cod_transaction_state);
  if (codigo !== "1") {
    if (CODIGOS_SIN_COBRO.has(codigo)) {
      // Un rechazo no toca la suscripción: la vigencia ya depende de la fecha, y un intento fallido no puede quitarle a nadie lo que
      // pagó ni sus días de gracia. La orden queda abierta a un reintento aprobado con la misma factura. El rechazo de un intento
      // viejo tampoco tapa otro que siga en proceso con la misma factura.
      await db.pendingOrder.updateMany({
        where: { id: orden.id, status: "pending", OR: [{ callbackRef: null }, { callbackRef: ref }] },
        data: { status: "rejected", callbackRef: ref || null },
      });
      return "rechazada";
    }
    // PSE o efectivo en proceso: se guarda la transacción para volver a preguntar por ella y para mostrarla en Suscripción.
    if (ref) await db.pendingOrder.updateMany({ where: { id: orden.id, status: { in: ["pending", "rejected"] } }, data: { status: "pending", callbackRef: ref } });
    return "pendiente";
  }

  // Una transacción de prueba no mueve dinero: nunca activa un plan.
  if (texto(datos.x_test_request).toUpperCase() === "TRUE") {
    // Si estaba «en proceso», ya terminó: que Suscripción no la siga anunciando.
    await db.pendingOrder.updateMany({ where: { id: orden.id, callbackRef: ref }, data: { callbackRef: null } });
    return "prueba";
  }

  const monto = Number.parseFloat(texto(datos.x_amount));
  const moneda = texto(datos.x_currency_code).toLowerCase();
  if (!ref || !Number.isFinite(monto) || Math.abs(Math.round(monto) - orden.amount) > 1 || (moneda && moneda !== "cop")) {
    console.error("[pagos-suscripcion] el valor o la moneda no son los de la orden: revisar a mano", { factura, ref, monto, moneda, esperado: orden.amount });
    // ePayco cobró algo que no es el precio del plan: lo decide una persona. Queda a la vista de quien pagó, con su referencia.
    if (ref) await db.pendingOrder.updateMany({ where: { id: orden.id, status: { not: "completed" } }, data: { status: "needs_review", callbackRef: ref } });
    return "monto_distinto";
  }

  const plan = normalizePlanId(orden.planType) ?? "pro";
  const ahora = opciones.ahora ?? new Date();
  try {
    const aplicada = await db.$transaction(async (tx) => {
      const reclamo = await tx.pendingOrder.updateMany({
        where: { id: orden.id, status: { not: "completed" } },
        data: { status: "completed", epaycoRef: ref, completedAt: ahora },
      });
      if (reclamo.count !== 1) return false;
      const anterior = await tx.subscription.findUnique({ where: { userId: orden.userId } });
      const vigencia = { status: "active", epaycoRef: ref, planId: plan, currentPeriodStart: ahora, currentPeriodEnd: finDelPeriodo(anterior, plan, ahora) };
      await tx.subscription.upsert({ where: { userId: orden.userId }, create: { userId: orden.userId, ...vigencia }, update: vigencia });
      return true;
    });
    return aplicada ? "activada" : "ya_aplicada";
  } catch (e) {
    // epaycoRef es único: esa transacción ya pagó otra orden.
    if ((e as { code?: string })?.code === "P2002") {
      console.error("[pagos-suscripcion] referencia ya aplicada a otra orden", { factura, ref });
      return "referencia_usada";
    }
    throw e;
  }
}

export type PagoEnCurso = { ref: string; plan: CanonicalPlan; monto: number; creadoEn: string; estado: "en_proceso" | "en_revision" };

/** El pago de plan que esta cuenta tiene en camino (o por revisar), para no dejarla creyendo que no pagó y que pague dos veces. */
export async function pagoEnCurso(userId: string, ahora: Date = new Date()): Promise<PagoEnCurso | null> {
  const { db } = await import("@/lib/db");
  const orden = await db.pendingOrder.findFirst({
    where: { userId, status: { in: ["pending", "needs_review"] }, callbackRef: { not: null }, createdAt: { gte: new Date(ahora.getTime() - DIAS_EN_PROCESO * DIA) } },
    orderBy: { createdAt: "desc" },
  });
  if (!orden?.callbackRef) return null;
  return {
    ref: orden.callbackRef,
    plan: normalizePlanId(orden.planType) ?? "pro",
    monto: orden.amount,
    creadoEn: orden.createdAt.toISOString(),
    estado: orden.status === "needs_review" ? "en_revision" : "en_proceso",
  };
}

/**
 * Vuelve a preguntarle a ePayco por las órdenes de plan que siguen abiertas y aplica lo que responda (por `aplicarPagoDeSuscripcion`,
 * como los otros dos caminos). Un fallo en una orden no detiene las demás: queda como estaba y se reintenta en la próxima corrida.
 */
export async function conciliarPlanesPendientes(
  consultar: (ref: string) => Promise<{ success: boolean; data: unknown }>,
  opciones: { hasta: number; ahora?: Date },
): Promise<{ revisadas: number; activadas: number }> {
  const { db } = await import("@/lib/db");
  const ahora = (opciones.ahora ?? new Date()).getTime();
  const ordenes = await db.pendingOrder.findMany({
    where: {
      status: "pending",
      // Los primeros minutos son de la persona, que todavía puede estar pagando.
      createdAt: { lt: new Date(ahora - 10 * 60_000) },
      OR: [
        { callbackRef: { not: null }, createdAt: { gte: new Date(ahora - DIAS_EN_PROCESO * DIA) } },
        { createdAt: { gte: new Date(ahora - DIAS_SIN_NOTICIA * DIA) } },
      ],
    },
    // Primero las que sí tienen una transacción en proceso.
    orderBy: [{ callbackRef: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
    take: 100,
  });
  let revisadas = 0;
  let activadas = 0;
  for (const orden of ordenes) {
    if (Date.now() >= opciones.hasta) break;
    revisadas++;
    try {
      for (const ref of new Set([orden.callbackRef, orden.ref])) {
        if (!ref) continue;
        const v = await consultar(ref);
        if (!v.success || !v.data) continue;
        // `soloDe`: la transacción tiene que ser de nuestro comercio y de la cuenta dueña de la orden.
        const r = await aplicarPagoDeSuscripcion(v.data as Record<string, unknown>, { soloDe: orden.userId });
        if (r === "ajena" || r === "sin_orden") continue; // no dice nada de esta orden
        if (r === "activada") activadas++;
        break;
      }
    } catch (e) {
      console.error("[pagos-suscripcion] no se pudo conciliar la orden", orden.ref, e instanceof Error ? e.message : e);
    }
  }
  return { revisadas, activadas };
}
