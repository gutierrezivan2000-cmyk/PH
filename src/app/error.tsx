"use client";

import { PantallaDeFallo } from "@/components/PantallaDeFallo";

/** Falla una pantalla fuera de la app (portal del residente, pagos, acceso, administración) o el armazón mismo. */
export default function ErrorGeneral({ error }: { error: unknown }) {
  return (
    <main data-shell="app" style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 20 }}>
      <PantallaDeFallo error={error} inicio="/" />
    </main>
  );
}
