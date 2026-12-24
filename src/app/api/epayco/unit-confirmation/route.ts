export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { validateSignatureWith, verifyTransaction } from "@/lib/epayco";
import { leerPKeyYMigrar } from "@/lib/epayco-llaves";
import { conciliarConEpayco } from "@/lib/pagos-residentes";

// ePayco server-to-server callback for a resident's administration payment.
// Same integrity model as the subscription confirmation, but:
//  - the signature is validated with the ADMIN's keys (funds settle to them);
//  - on approval we reconcile a UnitPayment into the unit's cartera (FIFO), in
//    conciliarConEpayco (lib/pagos-residentes): the same code the reconciliation
//    cron and the response page use.

export async function POST(req: NextRequest) {
  try {
    const bodyForm = await req.formData().catch(() => null);
    const params = bodyForm
      ? Object.fromEntries(bodyForm.entries())
      : Object.fromEntries(req.nextUrl.searchParams.entries());

    const {
      x_ref_payco,
      x_transaction_id,
      x_amount,
      x_currency_code,
      x_signature,
      x_cod_response,
      x_id_invoice,
    } = params as Record<string, string>;

    if (!x_ref_payco || !x_transaction_id || !x_id_invoice) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }

    try {
      const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
      await ensureAdminSchema();
    } catch { /* best effort */ }

    // 1) Resolve the order server-side (never trust the callback for who/how-much).
    const order = await db.unitPaymentOrder
      .findUnique({ where: { ref: x_id_invoice } })
      .catch(() => null);
    if (!order) {
      // Unknown invoice — ack so ePayco stops retrying, but do nothing.
      return NextResponse.json({ received: true, unknownOrder: true });
    }

    // 2) Signature with the ADMIN's own ePayco keys.
    const admin = await db.user.findUnique({
      where: { id: order.userId },
      select: { epaycoPCustId: true, epaycoPKey: true },
    });
    if (!admin?.epaycoPCustId || !admin?.epaycoPKey) {
      console.error("[unit-confirmation] admin ePayco keys missing", { ref: x_ref_payco });
      return NextResponse.json({ error: "Merchant not configured" }, { status: 400 });
    }
    // La P_KEY está cifrada en la base de datos: se descifra aquí, justo antes de calcular la firma (y, si seguía en claro,
    // se deja cifrada de paso). Nada de esto se registra ni se devuelve.
    const llave = await leerPKeyYMigrar(order.userId, admin.epaycoPKey, "unit-confirmation");
    if (llave.estado !== "ok") {
      console.error("[unit-confirmation] admin ePayco P_KEY unreadable", { ref: x_ref_payco, estado: llave.estado });
      if (llave.estado === "ausente") return NextResponse.json({ error: "Merchant not configured" }, { status: 400 });
      // No es una firma falsa: el administrador debe volver a ingresar su llave. Se marca para revisión (solo si sigue
      // pendiente) y se responde 503 para que ePayco reintente cuando ya la haya corregido: el cobro aprobado se acredita entonces.
      await db.unitPaymentOrder
        .updateMany({
          where: { id: order.id, status: "pending" },
          data: { status: "needs_review", failReason: "key_unreadable", callbackRef: x_ref_payco },
        })
        .catch(() => {});
      return NextResponse.json({ error: "Merchant key unreadable" }, { status: 503 });
    }
    const sigOk = validateSignatureWith(admin.epaycoPCustId, llave.pKey, {
      x_ref_payco,
      x_transaction_id,
      x_amount,
      x_currency_code,
      x_signature,
    });
    if (!sigOk) {
      // Could be forged — or the admin rotated their ePayco keys mid-flight,
      // which would silently strand a REAL payment. Flag it for review instead
      // of leaving the order pending forever with no trace.
      console.error("[unit-confirmation] invalid signature", { ref: x_ref_payco });
      // Solo si sigue pendiente: una orden ya acreditada nunca pasa a revisión por un callback falso.
      // No se escribe epaycoRef: es único y lo tomaría un callback sin firma, bloqueando después el pago real con esa referencia.
      // callbackRef no es único ni acredita nada: es la pista para que el administrador busque el pago en su panel de ePayco.
      await db.unitPaymentOrder
        .updateMany({
          where: { id: order.id, status: "pending" },
          data: { status: "needs_review", failReason: "invalid_signature", callbackRef: x_ref_payco },
        })
        .catch(() => {});
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }

    // 3) Re-confirm status directly with ePayco (status isn't signed).
    const verification = await verifyTransaction(x_ref_payco);
    if (!verification.success) {
      // La orden no se cierra: ePayco reintenta y la conciliación vuelve a preguntar con esta referencia (la firma sí la cubre). Si
      // ePayco dijo «aprobado» y nunca se logra comprobar, el administrador lo ve entre los pagos por revisar en vez de perderlo.
      await db.unitPaymentOrder
        .updateMany({
          where: { id: order.id, status: { in: ["pending", "needs_review"] } },
          data: { callbackRef: x_ref_payco, failReason: String(x_cod_response) === "1" ? "unverified_approved" : null },
        })
        .catch(() => {});
      return NextResponse.json({ error: "Verification unavailable, retry" }, { status: 503 });
    }

    // 4) El estado, la factura y si es de prueba salen de la consulta a ePayco; la referencia, el monto y la moneda, del aviso firmado.
    // ANTI-REPLAY: x_id_invoice no lo cubre la firma, así que una tupla firmada podría apuntarse a OTRA orden del mismo monto:
    // conciliarConEpayco exige que la factura verificada sea la de esta orden.
    const resultado = await conciliarConEpayco(
      order,
      { ...verification.data, x_cod_response: verification.data?.x_cod_response ?? x_cod_response, x_ref_payco, x_amount, x_currency_code },
      { verificado: true, custId: admin.epaycoPCustId },
      "Pago en línea (ePayco)"
    );
    if (resultado === "ajena") {
      console.error("[unit-confirmation] invoice mismatch", {
        ref: x_ref_payco,
        callbackInvoice: x_id_invoice,
        verifiedInvoice: verification.data?.x_id_invoice,
      });
      return NextResponse.json({ error: "Invoice mismatch" }, { status: 400 });
    }
    if (resultado === "ya_acreditada") return NextResponse.json({ received: true, alreadyProcessed: true });
    if (resultado === "prueba") return NextResponse.json({ received: true, test: true });
    if (resultado === "revision") return NextResponse.json({ received: true, needsReview: true });

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[unit-confirmation] Error:", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  return POST(req);
}
