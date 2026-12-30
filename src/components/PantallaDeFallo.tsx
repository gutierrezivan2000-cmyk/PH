"use client";

import { useEffect } from "react";
import { Boton, ErrorCarga } from "@/components/kit";

/**
 * Lo que se ve cuando una pantalla falla al dibujarse. Sin esto Next.js muestra la suya, en inglés y sin menú.
 *
 * Recarga la página en vez de volver a dibujarla: también sirve cuando lo que falta es un archivo de una versión anterior de la app.
 */
export function PantallaDeFallo({ error, inicio }: { error: unknown; inicio: string }) {
  useEffect(() => { console.error("[pantalla]", error); }, [error]);
  return (
    <ErrorCarga
      titulo="No pudimos mostrar esta pantalla."
      texto="El fallo es de la app, no tuyo. Recarga la página; si vuelve a pasar, escríbenos a soporte@sophiagrouph.com y cuéntanos qué estabas haciendo."
      acciones={<><Boton onClick={() => window.location.reload()}>Recargar la página</Boton><Boton variante="secundario" href={inicio}>Ir al inicio</Boton></>}
    />
  );
}
