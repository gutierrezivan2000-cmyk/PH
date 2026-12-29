/**
 * Pago en línea de la administración (residente → cuenta ePayco del administrador): el ÚNICO sitio que decide si un pago se acredita
 * en la cartera. Lo usan el aviso de ePayco (/api/epayco/unit-confirmation), la conciliación (/api/cron/reconcile-payments), la
 * página a la que vuelve el residente (/pago/respuesta) y el administrador cuando resuelve a mano un pago por revisar.
 *
 * Reglas:
 *   - Un cobro se acredita UNA sola vez: se reclama con una actualización condicionada en la misma transacción que crea el pago.
 *   - Un cobro ya acreditado no cambia de estado nunca más: si volviera a «pendiente», el siguiente aviso lo acreditaría otra vez.
 *   - Un pago aprobado que no se puede acreditar solo queda «en revisión», a la vista del administrador; no se pierde en silencio.
 */
import type { Prisma } from "@/generated/prisma/client";
import { applyPaymentFifoTx, fmtCOP } from "@/lib/cartera";
import { OPCIONES_TX_CARTERA } from "@/lib/cartera-movimientos";
import { registrarEvento } from "@/lib/agentes/eventos";

export type OrdenDePago = {
  id: string;
  ref: string;
  userId: string;
  propertyId: string;
  unitId: string;
  amount: number;
  status: string;
  test: boolean;
};

/** Estados desde los que un pago aprobado todavía se puede acreditar: todos menos «completed». */
export const ESTADOS_ACREDITABLES = ["pending", "needs_review", "rejected", "test"];

/** Por qué un pago quedó por revisar. `acreditable`: el administrador puede acreditarlo por el valor del cobro. */
export const MOTIVOS_DE_REVISION: Record<string, { texto: string; acreditable: boolean }> = {
  invalid_signature: {
    texto: "ePayco avisó de este pago, pero la firma no coincide con tus llaves. Revisa la P_KEY y el P_CUST_ID en Residentes, en «Ajustes del portal».",
    acreditable: true,
  },
  key_unreadable: { texto: "No pudimos leer tu P_KEY guardada. Vuelve a ingresarla en Residentes, en «Ajustes del portal».", acreditable: true },
  unverified_approved: { texto: "ePayco avisó que el pago fue aprobado, pero no respondió cuando fuimos a comprobarlo.", acreditable: true },
  real_payment_on_test_order: { texto: "Se cobró de verdad un pago que se abrió en modo de pruebas.", acreditable: true },
  reference_already_used: { texto: "Esa referencia de ePayco ya se acreditó en otro cobro.", acreditable: false },
  amount_mismatch: {
    texto: "El valor que reportó ePayco no es el del cobro. Regístralo con «Registrar pago» por el valor que recibiste y descarta este aviso.",
    acreditable: false,
  },
  reconcile_error: { texto: "Ocurrió un error al acreditarlo.", acreditable: true },
  expired_without_confirmation: { texto: "ePayco no lo ha confirmado en tres días. Un pago en efectivo puede tardar más.", acreditable: true },
};
export const MOTIVO_DESCONOCIDO = { texto: "Este pago no se pudo acreditar automáticamente.", acreditable: true };

/** Códigos de ePayco que cierran un intento sin cobro: rechazada, fallida, expirada, abandonada y cancelada. */
const CODIGOS_SIN_COBRO = new Set(["2", "4", "9", "10", "11"]);
const CODIGO_REVERSADA = "6";

const texto = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());

/** Reclama el cobro y crea el pago en la cartera. false si otro proceso ya lo había acreditado. Va dentro de una transacción. */
export async function acreditarOrdenTx(
  tx: Prisma.TransactionClient,
  orden: Pick<OrdenDePago, "id" | "userId" | "propertyId" | "unitId" | "amount">,
  pago: { epaycoRef: string | null; referencia: string | null; nota: string; desde?: string[] }
): Promise<boolean> {
  // `epaycoRef` es único: si esa transacción de ePayco ya acreditó otro cobro, esto falla y se revierte todo.
  const reclamo = await tx.unitPaymentOrder.updateMany({
    where: { id: orden.id, status: { in: pago.desde ?? ESTADOS_ACREDITABLES } },
    data: { status: "completed", epaycoRef: pago.epaycoRef, completedAt: new Date() },
  });
  if (reclamo.count !== 1) return false;
  const { allocations } = await applyPaymentFifoTx(tx as unknown as Parameters<typeof applyPaymentFifoTx>[0], orden.unitId, orden.amount);
  await tx.unitPayment.create({
    data: {
      userId: orden.userId,
      propertyId: orden.propertyId,
      unitId: orden.unitId,
      amount: orden.amount,
      method: "online",
      reference: pago.referencia,
      note: pago.nota,
      allocations: allocations as unknown as object,
      receivedAt: new Date(),
    },
  });
  return true;
}

async function anotar(orden: OrdenDePago, accion: string, frase: (unidad: string) => string): Promise<void> {
  const { db } = await import("@/lib/db");
  const unidad = await db.unit.findUnique({ where: { id: orden.unitId }, select: { label: true } }).catch(() => null);
  await registrarEvento({
    userId: orden.userId,
    propertyId: orden.propertyId,
    modulo: "cartera",
    accion,
    resumen: frase(unidad?.label ?? "una unidad"),
    refType: "Unit",
    refId: orden.unitId,
    actor: "residente",
  });
}

export type ResultadoConciliacion =
  | "acreditada"
  | "ya_acreditada"
  | "rechazada"
  | "pendiente"
  | "prueba"
  | "revision"
  /** La transacción consultada no es de este cobro o no es de este comercio: no se toca nada. */
  | "ajena";

/**
 * Aplica a un cobro lo que ePayco respondió sobre su transacción.
 *
 * `datos` tiene que venir de una consulta a ePayco, no del navegador ni del cuerpo del aviso: ese aviso no trae firmados ni el
 * estado ni la factura. `comercio.verificado` es true cuando la firma ya se validó con las llaves del administrador; si no, se exige
 * que la transacción sea de su cuenta (cualquiera puede crear, en SU propio comercio, un pago con la misma factura).
 */
export async function conciliarConEpayco(
  orden: OrdenDePago,
  datos: Record<string, unknown>,
  comercio: { verificado: boolean; custId: string | null | undefined },
  nota: string
): Promise<ResultadoConciliacion> {
  const { db } = await import("@/lib/db");
  if (texto(datos.x_id_invoice) !== orden.ref) return "ajena";
  if (!comercio.verificado && (!texto(comercio.custId) || texto(datos.x_cust_id_cliente) !== texto(comercio.custId))) return "ajena";

  const refPayco = texto(datos.x_ref_payco) || null;
  const codigo = texto(datos.x_cod_response) || texto(datos.x_cod_transaction_state);
  if (orden.status === "completed") {
    if (codigo === CODIGO_REVERSADA) {
      await anotar(orden, "pago_en_linea_reversado", (u) => `ePayco reversó el pago en línea de ${fmtCOP(orden.amount)} de ${u} (ref. ${refPayco ?? "sin dato"}): revisa si debes eliminarlo de la cartera`);
    }
    return "ya_acreditada";
  }

  /** Solo cambia un cobro que nadie haya acreditado entre la lectura y esta escritura. */
  const marcar = (data: Prisma.UnitPaymentOrderUpdateManyMutationInput) =>
    db.unitPaymentOrder.updateMany({ where: { id: orden.id, status: { in: ESTADOS_ACREDITABLES } }, data });
  const aRevision = async (motivo: string): Promise<ResultadoConciliacion> => {
    console.error("[pagos-residentes] pago por revisar", { orden: orden.ref, refPayco, motivo });
    await marcar({ status: "needs_review", failReason: motivo, callbackRef: refPayco });
    return "revision";
  };

  if (CODIGOS_SIN_COBRO.has(codigo)) {
    // El rechazo tardío de un intento viejo no tapa otro intento del mismo cobro que ePayco avisó como aprobado.
    await db.unitPaymentOrder.updateMany({
      where: { id: orden.id, status: { in: ["pending", "needs_review"] }, OR: [{ callbackRef: null }, { callbackRef: refPayco }, { failReason: null }] },
      data: { status: "rejected", callbackRef: refPayco },
    });
    return "rechazada";
  }
  if (codigo !== "1") {
    // PSE en curso o pago en efectivo: se espera la respuesta definitiva y se guarda la referencia para volver a preguntar.
    if (refPayco) await db.unitPaymentOrder.updateMany({ where: { id: orden.id, status: "pending" }, data: { callbackRef: refPayco } });
    return "pendiente";
  }

  const esPrueba = texto(datos.x_test_request).toUpperCase() === "TRUE";
  if (esPrueba) {
    await marcar({ status: "test", callbackRef: refPayco, failReason: null, completedAt: new Date() });
    return "prueba";
  }
  if (orden.test) return aRevision("real_payment_on_test_order");

  const monto = Number.parseFloat(texto(datos.x_amount));
  const moneda = texto(datos.x_currency_code).toLowerCase();
  if (!Number.isFinite(monto) || Math.abs(Math.round(monto) - orden.amount) > 1 || (moneda && moneda !== "cop")) return aRevision("amount_mismatch");

  try {
    const acreditado = await db.$transaction((tx) => acreditarOrdenTx(tx, orden, { epaycoRef: refPayco, referencia: refPayco, nota }), OPCIONES_TX_CARTERA);
    if (!acreditado) return "ya_acreditada";
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002") return aRevision("reference_already_used");
    throw e;
  }
  await anotar(orden, "pago_en_linea_acreditado", (u) => `Pago en línea de ${fmtCOP(orden.amount)} acreditado en ${u} (ePayco)`);
  return "acreditada";
}

/**
 * Cuando el residente vuelve de ePayco, la página de respuesta ya consultó la transacción: si es de un cobro nuestro, se acredita ahí
 * mismo en vez de depender solo del aviso (que puede no llegar). Nunca lanza: es un respaldo y no puede romper la página.
 */
export async function conciliarDesdeRespuesta(datos: Record<string, unknown>, refDeRespuesta: string): Promise<ResultadoConciliacion | null> {
  try {
    const factura = texto(datos.x_id_invoice);
    if (!factura.startsWith("uadm-")) return null; // no es un pago de administración (p. ej. la suscripción a SOPH.IA)
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { db } = await import("@/lib/db");
    const orden = await db.unitPaymentOrder.findUnique({ where: { ref: factura } });
    if (!orden) return null;
    const admin = await db.user.findUnique({ where: { id: orden.userId }, select: { epaycoPCustId: true } });
    const r = await conciliarConEpayco(orden, datos, { verificado: false, custId: admin?.epaycoPCustId }, "Pago en línea (ePayco)");
    if (r === "pendiente") await db.unitPaymentOrder.updateMany({ where: { id: orden.id, status: "pending" }, data: { respuestaRef: refDeRespuesta } });
    return r;
  } catch (e) {
    console.error("[pagos-residentes] no se pudo conciliar desde la página de respuesta:", e instanceof Error ? e.message : e);
    return null;
  }
}

export type VistaDelPago = "aprobado" | "por_revisar" | "prueba" | "en_proceso" | "sin_cobro" | "confirmando";

/**
 * Qué se le dice al residente que vuelve de ePayco. Un pago cancelado, vencido o fallido NO es un pago «en verificación»: decirle que lo
 * recibimos lo dejaba tranquilo, sin pagar y entrando en mora.
 */
export function vistaDelPago(datos: Record<string, unknown>, resultado: ResultadoConciliacion | null): VistaDelPago {
  const codigo = texto(datos.x_cod_response) || texto(datos.x_cod_transaction_state);
  if (CODIGOS_SIN_COBRO.has(codigo) || codigo === CODIGO_REVERSADA) return "sin_cobro";
  if (codigo === "1") {
    if (resultado === "prueba" || texto(datos.x_test_request).toUpperCase() === "TRUE") return "prueba";
    if (resultado === "ajena") return "confirmando"; // no entró a la cuenta de su administración: no se le da por pagado
    return resultado === "revision" ? "por_revisar" : "aprobado";
  }
  return codigo === "3" || codigo === "7" || codigo === "8" ? "en_proceso" : "confirmando";
}
