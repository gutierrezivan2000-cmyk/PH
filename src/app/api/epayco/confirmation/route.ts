import { NextRequest, NextResponse } from "next/server";
import { validateConfirmationSignature, verifyTransaction } from "@/lib/epayco";
import { aplicarPagoDeSuscripcion } from "@/lib/pagos-suscripcion";

/**
 * Aviso de ePayco (servidor a servidor) sobre el pago de un plan.
 *
 * La firma solo cubre referencia, transacción, valor y moneda: ni el estado ni la factura. Por eso, además de validarla, se le
 * pregunta a ePayco por esa referencia y se usa SOLO su respuesta (ver lib/pagos-suscripcion.ts). Si ePayco no contesta, se responde
 * 503 para que reintente más tarde en vez de actuar con datos sin comprobar.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.formData().catch(() => null);
    const p = (body ? Object.fromEntries(body.entries()) : Object.fromEntries(req.nextUrl.searchParams.entries())) as Record<string, string>;
    if (!p.x_ref_payco || !p.x_transaction_id) {
      return NextResponse.json({ error: "Missing parameters" }, { status: 400 });
    }
    const firmado = validateConfirmationSignature({
      x_ref_payco: p.x_ref_payco,
      x_transaction_id: p.x_transaction_id,
      x_amount: p.x_amount,
      x_currency_code: p.x_currency_code,
      x_signature: p.x_signature,
    });
    if (!firmado) {
      console.error("[ePayco confirmation] firma inválida", { ref: p.x_ref_payco });
      return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
    }
    const consulta = await verifyTransaction(p.x_ref_payco);
    if (!consulta.success || !consulta.data) {
      console.error("[ePayco confirmation] ePayco no confirmó la transacción: que reintente", { ref: p.x_ref_payco });
      return NextResponse.json({ error: "Verification unavailable, retry" }, { status: 503 });
    }
    // La factura del aviso no va firmada: si no es la que ePayco tiene registrada, alguien la cambió.
    const factura = String(consulta.data.x_id_invoice ?? "");
    if (p.x_id_invoice && factura && factura !== p.x_id_invoice) {
      console.error("[ePayco confirmation] la factura no coincide: posible repetición", { ref: p.x_ref_payco });
      return NextResponse.json({ error: "Invoice mismatch" }, { status: 400 });
    }
    const resultado = await aplicarPagoDeSuscripcion(consulta.data as Record<string, unknown>);
    if (resultado === "monto_distinto") return NextResponse.json({ error: "Amount mismatch" }, { status: 400 });
    return NextResponse.json({ received: true, resultado });
  } catch (error) {
    console.error("[ePayco confirmation]", error);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}

/** Según cómo esté configurada la cuenta, ePayco avisa por GET (los datos llegan en la dirección). Sin esto respondía 405. */
export async function GET(req: NextRequest) {
  return POST(req);
}
