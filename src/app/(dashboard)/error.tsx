"use client";

import { Pagina, Pieza } from "@/components/kit";
import { PantallaDeFallo } from "@/components/PantallaDeFallo";

/** Falla una pantalla de la app: el menú sigue en su sitio y se puede ir a cualquier otra. */
export default function ErrorDePantalla({ error }: { error: unknown }) {
  return <Pagina><Pieza><PantallaDeFallo error={error} inicio="/dashboard" /></Pieza></Pagina>;
}
