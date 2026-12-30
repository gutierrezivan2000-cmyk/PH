import type { ComingSoonKey } from "@/lib/feature-flags";

/** Dónde se hace de verdad una obligación de la bitácora. `modulo`: si la cuenta no lo tiene abierto, quien llama decide a dónde ir. */
export type DestinoDeObligacion = { ruta: string; accion: string; modulo?: ComingSoonKey };

/**
 * Lo que vence tiene que llevar a la pantalla que lo cierra: «Convocar» abría un chat vacío con Themis y «Publicar acta» abría Generar,
 * donde generar el acta no quitaba el pendiente. Lo que se hace fuera de la app (fumigar, renovar una póliza) no tiene destino.
 */
export function destinoDeObligacion(it: { category: string; key: string; title: string }): DestinoDeObligacion | null {
  if (it.category === "asamblea" || (it.category === "legal" && it.key.startsWith("asamblea-"))) {
    const accion = /^publicar acta/i.test(it.title) ? "Publicar" : /^enviar convocatoria/i.test(it.title) || it.category === "legal" ? "Convocar" : "Revisar";
    return { ruta: "/dashboard/asambleas", accion, modulo: "asambleas" };
  }
  if (it.category === "informe") return { ruta: "/dashboard/generar", accion: "Generar" };
  if (it.category === "finanzas") return { ruta: "/dashboard/presupuesto", accion: "Preparar", modulo: "presupuesto" };
  return null;
}
