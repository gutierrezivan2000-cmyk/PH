"use client";

import { useState } from "react";
import { AVISO_EPAYCO_BLOQUEADO, cargarEpayco } from "@/lib/epayco-cliente";
import { recordarPortal } from "@/lib/portal-de-regreso";

export function PortalPay({ token, balanceText, pruebas = false }: { token: string; balanceText: string; pruebas?: boolean }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Se avisa ANTES de pagar, no después: el residente no debe creer que quedó al día con un pago de prueba.
  const [testMode, setTestMode] = useState(pruebas);

  async function pay() {
    setError("");
    setBusy(true);
    try {
      // Primero la ventana de pago: si no puede abrir, no se deja un cobro pendiente que nadie va a pagar.
      const ePayco = await cargarEpayco().catch(() => null);
      if (!ePayco) {
        setError(AVISO_EPAYCO_BLOQUEADO);
        return;
      }
      const res = await fetch("/api/portal/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "No se pudo iniciar el pago.");
        return;
      }
      setTestMode(!!data.test);
      recordarPortal(token);
      const handler = ePayco.checkout.configure({ key: data.publicKey, test: !!data.test });
      handler.open({
        name: data.name,
        description: data.description,
        invoice: data.ref,
        currency: data.currency || "cop",
        amount: String(data.amount),
        tax_base: "0",
        tax: "0",
        country: "co",
        lang: "es",
        external: "false",
        confirmation: data.confirmationUrl,
        response: data.responseUrl,
      });
    } catch {
      setError("No se pudo iniciar el pago. Intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        onClick={pay}
        disabled={busy}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          background: "#1f2937",
          color: "#fff",
          borderRadius: 14,
          padding: "14px 20px",
          border: "none",
          fontWeight: 700,
          fontSize: 15,
          cursor: busy ? "default" : "pointer",
          opacity: busy ? 0.7 : 1,
          boxShadow: "0 4px 16px -4px rgba(0,0,0,0.3)",
        }}
      >
        {busy ? "Abriendo pasarela…" : `Pagar ${balanceText} en línea`}
      </button>
      {error && <p role="alert" style={{ fontSize: 15, color: "#b91c1c", margin: "8px 0 0", textAlign: "center" }}>{error}</p>}
      {testMode && (
        <p style={{ fontSize: 14.5, color: "#b45309", background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 16, padding: "8px 12px", margin: "8px 0 0", textAlign: "center" }}>
          <strong>Modo de pruebas:</strong> esta transacción es de prueba y <strong>no</strong> abonará a tu saldo.
        </p>
      )}
      <p style={{ fontSize: 13.5, color: "#55607A", margin: "8px 0 0", textAlign: "center" }}>
        Pago seguro procesado por ePayco directamente a la administración. El saldo se actualiza al confirmarse.
      </p>
    </div>
  );
}
