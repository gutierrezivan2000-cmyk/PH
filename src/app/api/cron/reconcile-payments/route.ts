export const runtime = "nodejs";
export const maxDuration = 120;

import { secretoCoincide } from "@/lib/secreto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyTransaction } from "@/lib/epayco";
import { conciliarConEpayco } from "@/lib/pagos-residentes";
import { conciliarPlanesPendientes } from "@/lib/pagos-suscripcion";

// Safety net for resident online payments: a callback can be lost (ePayco's
// validation API down during all retries, admin rotated their keys mid-flight,
// network blip). Without this, the resident is charged but the cartera never
// reflects it — they'd get mora, intereses and a collection letter.
//
// Every 15 min we sweep orders that have been pending too long and ask ePayco
// directly what happened: first with the reference ePayco itself gave us (when
// the resident came back, or in a callback we could not verify) and, as a last
// resort, with the order's own invoice.
//
// The same sweep covers plan payments (PendingOrder): a PSE or cash payment is
// approved hours later, when nobody is looking at the response page.

const STALE_MINUTES = 20;
const MAX_AGE_HOURS = 72; // beyond this ePayco won't have a live reference
const PAGE_SIZE = 25;
// Presupuesto de tiempo (maxDuration es 120s): se deja margen para cerrar la
// respuesta. Se recorre TODA la cola con cursor hasta agotarlo, de modo que las
// órdenes abandonadas del frente de la cola no impidan revisar las nuevas.
const TIME_BUDGET_MS = 90_000;
const VERIFY_TIMEOUT_MS = 6_000; // una consulta lenta no puede consumir todo el presupuesto
const CONCURRENCY = 5;
/** Los planes van primero, con su propia porción del tiempo: son pocos y nunca dejan sin turno a los pagos de los residentes. */
const PLANES_BUDGET_MS = 25_000;

// Una orden en revisión por estos motivos aún puede resolverse sola (p. ej. el administrador ya corrigió su P_KEY, o el aviso con la
// firma mala era falso): se sigue preguntando a ePayco. Las demás esperan la decisión del administrador.
const MOTIVOS_QUE_SE_REINTENTAN = ["invalid_signature", "key_unreadable", "invoice_mismatch", "reconcile_error", "unverified_approved"];

type Verificacion = Awaited<ReturnType<typeof verifyTransaction>>;

// Consulta a ePayco con tope de tiempo; si vence se trata como "sin respuesta".
async function verificarConTope(ref: string): Promise<Verificacion> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      verifyTransaction(ref),
      new Promise<Verificacion>((resolve) => {
        timer = setTimeout(() => resolve({ success: false, status: "timeout", data: null }), VERIFY_TIMEOUT_MS);
      }),
    ]);
  } catch {
    return { success: false, status: "error", data: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authz = req.headers.get("authorization");
  if (!secret || !secretoCoincide(authz, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
  } catch { /* best effort */ }

  const now = Date.now();
  const staleBefore = new Date(now - STALE_MINUTES * 60 * 1000);
  const tooOld = new Date(now - MAX_AGE_HOURS * 60 * 60 * 1000);

  let checked = 0;
  let reconciled = 0;
  let expired = 0;

  // Aparte: si falla la de los planes, la de los residentes corre igual.
  let planes = { revisadas: 0, activadas: 0 };
  try {
    planes = await conciliarPlanesPendientes(verificarConTope, { hasta: now + PLANES_BUDGET_MS });
  } catch (error) {
    console.error("[reconcile-payments] planes", error);
  }

  try {
    type Order = Awaited<ReturnType<typeof db.unitPaymentOrder.findMany>>[number];
    const deadline = now + TIME_BUDGET_MS;
    const where = {
      createdAt: { lt: staleBefore, gt: tooOld },
      OR: [{ status: "pending" }, { status: "needs_review", failReason: { in: MOTIVOS_QUE_SE_REINTENTAN } }],
    };

    // El comercio de cada administrador: una transacción solo vale si entró a SU cuenta de ePayco.
    const comercios = new Map<string, Promise<string | null>>();
    const comercioDe = (userId: string) => {
      let c = comercios.get(userId);
      if (!c) {
        c = db.user.findUnique({ where: { id: userId }, select: { epaycoPCustId: true } }).then((u) => u?.epaycoPCustId ?? null);
        comercios.set(userId, c);
      }
      return c;
    };

    async function procesar(order: Order) {
      const custId = await comercioDe(order.userId);
      for (const ref of new Set([order.respuestaRef, order.callbackRef, order.ref])) {
        if (!ref) continue;
        const v = await verificarConTope(ref);
        if (!v.success || !v.data) continue;
        const r = await conciliarConEpayco(order, v.data, { verificado: false, custId }, "Pago en línea conciliado automáticamente");
        if (r === "ajena") continue; // de otra factura o de otro comercio: no dice nada de esta orden
        if (r === "acreditada") reconciled++;
        return;
      }
    }

    // Más nuevas primero (un pago con callback perdido es lo más probable en las
    // recientes) y paginación por cursor sobre toda la cola hasta agotar el tiempo.
    let cursor: string | undefined;
    outer: while (Date.now() < deadline) {
      const page: Order[] = await db.unitPaymentOrder.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: PAGE_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (page.length === 0) break;
      cursor = page[page.length - 1].id;
      for (let i = 0; i < page.length; i += CONCURRENCY) {
        if (Date.now() >= deadline) break outer;
        const lote = page.slice(i, i + CONCURRENCY);
        checked += lote.length;
        // Un fallo en una orden no detiene el resto; queda como estaba y se reintenta en la próxima corrida.
        await Promise.all(lote.map((o) => procesar(o).catch((e) => console.error("[reconcile-payments] falló", o.ref, e))));
      }
      if (page.length < PAGE_SIZE) break;
    }

    // Orders older than the window that never confirmed: close them so they
    // stop being swept (the resident was never charged, or it needs a human).
    // Las que ePayco avisó como aprobadas conservan ese motivo: son las primeras que el administrador debe mirar.
    const avisadas = await db.unitPaymentOrder.updateMany({
      where: { status: "pending", createdAt: { lt: tooOld }, failReason: "unverified_approved" },
      data: { status: "needs_review" },
    });
    const stuck = await db.unitPaymentOrder.updateMany({
      where: { status: "pending", createdAt: { lt: tooOld } },
      data: { status: "needs_review", failReason: "expired_without_confirmation" },
    });
    expired = avisadas.count + stuck.count;

    return NextResponse.json({ ok: true, checked, reconciled, expired, planes });
  } catch (error) {
    console.error("[reconcile-payments]", error);
    return NextResponse.json({ error: "Error en la conciliación" }, { status: 500 });
  }
}
