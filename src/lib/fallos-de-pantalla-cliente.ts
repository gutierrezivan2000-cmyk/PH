import { limpiarAviso } from "@/lib/fallos-de-pantalla";

/** Fallos ya avisados: React puede dibujar dos veces la misma pantalla de fallo. */
const avisados = new WeakSet<object>();

/**
 * Avisa al servidor de un fallo de dibujo, una vez por fallo. Nunca lanza ni espera: sin red, la pantalla de fallo sigue igual.
 *
 * `fetch` con `keepalive` y no `sendBeacon`: los dos sobreviven a que la persona recargue enseguida, pero solo `fetch` deja quitar el
 * referente, que lleva la dirección completa (con el token del portal y los parámetros) y también queda en los registros.
 */
export function avisarFallo(error: unknown): void {
  try {
    const esObjeto = typeof error === "object" && error !== null;
    if (esObjeto) {
      if (avisados.has(error)) return;
      avisados.add(error);
    }
    const e: { name?: unknown; message?: unknown; digest?: unknown } = esObjeto ? error : { message: error };
    const aviso = limpiarAviso({ nombre: e.name, mensaje: e.message, ruta: window.location.pathname, digest: e.digest });
    fetch("/api/fallos-de-pantalla", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(aviso),
      keepalive: true,
      referrerPolicy: "no-referrer",
    }).catch(() => {});
  } catch {
    // Avisar es un extra: no puede empeorar una pantalla que ya falló.
  }
}
