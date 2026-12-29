"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { portalDeRegreso } from "@/lib/portal-de-regreso";

const suscribirNada = () => () => {};

/** Botón de vuelta al portal del que salió el pago. En otro navegador (algunos PSE) no se conoce: se dice cómo volver a entrar. */
export function VolverAlPortal() {
  const href = useSyncExternalStore(suscribirNada, portalDeRegreso, () => null);
  if (!href) {
    return (
      <p style={{ fontSize: 12.5, color: "#6b7280", lineHeight: 1.6, margin: 0 }}>
        Para volver a tu portal, abre el enlace que te envió la administración. ¿No lo tienes?{" "}
        <Link href="/portal" style={{ color: "#2F45E0", fontWeight: 600 }}>Recupéralo aquí</Link>.
      </p>
    );
  }
  return (
    <a
      href={href}
      style={{ display: "inline-block", background: "#2F45E0", color: "#fff", borderRadius: 12, padding: "13px 22px", fontSize: 15, fontWeight: 700, textDecoration: "none" }}
    >
      Volver a mi portal
    </a>
  );
}
