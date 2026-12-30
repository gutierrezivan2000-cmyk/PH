export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import { CheckCircle2, Clock, XCircle } from "lucide-react";
import type { VistaDelPago } from "@/lib/pagos-residentes";
import { VolverAlPortal } from "./VolverAlPortal";

const VERDE = { color: "#15803d", bg: "#f0fdf4", border: "#bbf7d0" };
const AMBAR = { color: "#b45309", bg: "#fffbeb", border: "#fde68a" };
const ROJO = { color: "#b91c1c", bg: "#fef2f2", border: "#fecaca" };
const GRIS = { color: "#4b5563", bg: "#f9fafb", border: "#e5e7eb" };

const VISTAS: Record<VistaDelPago | "sin_referencia", { icon: typeof Clock; title: string; msg: string } & typeof GRIS> = {
  aprobado: { icon: CheckCircle2, ...VERDE, title: "Pago aprobado", msg: "Tu pago fue procesado correctamente. Tu estado de cuenta se actualizará en unos minutos." },
  por_revisar: { icon: CheckCircle2, ...VERDE, title: "Pago aprobado", msg: "ePayco aprobó tu pago y la administración debe revisarlo antes de abonarlo a tu cuenta. Guarda la referencia por si te la piden." },
  prueba: { icon: Clock, ...AMBAR, title: "Fue un pago de prueba", msg: "No se cobró dinero y tu saldo no cambia. La administración todavía tiene el pago en línea en modo de pruebas." },
  en_proceso: { icon: Clock, ...AMBAR, title: "Pago en proceso", msg: "Tu banco todavía no lo confirma. Tu saldo se actualizará solo cuando lo apruebe; no pagues otra vez mientras tanto." },
  sin_cobro: { icon: XCircle, ...ROJO, title: "El pago no se completó", msg: "No se abonó nada a tu cuenta: el pago fue rechazado, cancelado o se venció. Vuelve a tu portal para intentarlo de nuevo." },
  confirmando: { icon: Clock, ...GRIS, title: "Estamos confirmando tu pago", msg: "ePayco todavía no nos responde por este pago. Si se aprobó, tu estado de cuenta se actualizará solo. Revísalo en unos minutos." },
  sin_referencia: { icon: Clock, ...GRIS, title: "No sabemos si pagaste", msg: "Llegaste aquí sin los datos del pago. Si alcanzaste a pagar, tu estado de cuenta se actualizará solo; si no, vuelve a tu portal e inténtalo de nuevo." },
};

// ePayco redirects the resident here with ?ref_payco=... after the checkout.
export default async function PagoRespuestaPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const refRaw = sp.ref_payco ?? sp.x_ref_payco;
  const refRecibida = Array.isArray(refRaw) ? refRaw[0] : refRaw;
  // Si la persona cierra la ventana de pago, a veces llega la palabra «undefined» en lugar de una referencia.
  const ref = refRecibida && /^[A-Za-z0-9-]{4,40}$/.test(refRecibida) && refRecibida !== "undefined" ? refRecibida : null;

  let vista: VistaDelPago | "sin_referencia" = ref ? "confirmando" : "sin_referencia";
  if (ref && process.env.DEMO_MODE !== "true") {
    try {
      const { verifyTransaction } = await import("@/lib/epayco");
      const v = await verifyTransaction(ref);
      if (v.success) {
        // Respaldo del aviso de ePayco: si es un pago de administración, se acredita (una sola vez) con esta misma consulta.
        const { conciliarDesdeRespuesta, vistaDelPago } = await import("@/lib/pagos-residentes");
        vista = vistaDelPago(v.data ?? {}, await conciliarDesdeRespuesta(v.data ?? {}, ref));
      }
    } catch {
      /* show generic */
    }
  }

  const cfg = VISTAS[vista];
  const Icon = cfg.icon;

  return (
    <div style={{ minHeight: "100vh", background: "#f4f4f5", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "var(--f-texto)" }}>
      <div style={{ maxWidth: 440, width: "100%", background: "#fff", borderRadius: 18, padding: 40, textAlign: "center", boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}>
        <div style={{ width: 64, height: 64, borderRadius: 18, background: cfg.bg, border: `1px solid ${cfg.border}`, display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 18px" }}>
          <Icon style={{ width: 32, height: 32, color: cfg.color }} />
        </div>
        <h1 style={{ fontSize: 21, fontWeight: 800, color: "#1f2937", margin: "0 0 8px" }}>{cfg.title}</h1>
        <p style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.6, margin: "0 0 20px" }}>{cfg.msg}</p>
        {ref && (
          <p style={{ fontSize: 11.5, color: "#9ca3af", margin: "0 0 20px", fontFamily: "monospace" }}>
            Referencia: {ref}
          </p>
        )}
        <VolverAlPortal />
      </div>
    </div>
  );
}
