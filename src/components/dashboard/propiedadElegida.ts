/**
 * La copropiedad con la que se está trabajando, compartida entre pantallas.
 *
 * Cada módulo elegía por su cuenta «la primera de la lista»: quien miraba la cartera del edificio B y pulsaba «Agregar unidades»
 * terminaba en Residentes con el edificio A, y la importación caía en el edificio equivocado. Manda la dirección (`?propiedad=<id>`,
 * para enlazar a una en concreto); si no viene, la última que se eligió en esta pestaña.
 */
const CLAVE = "sophia-propiedad";
export const PARAMETRO_PROPIEDAD = "propiedad";

/** La que pide la dirección o la última elegida. No comprueba que exista: para eso está `propiedadInicial`. */
export function propiedadRecordada(): string | null {
  if (typeof window === "undefined") return null;
  const pedida = new URLSearchParams(window.location.search).get(PARAMETRO_PROPIEDAD);
  if (pedida) return pedida;
  try {
    return sessionStorage.getItem(CLAVE);
  } catch {
    return null;
  }
}

/** La copropiedad con la que debe abrir una pantalla: la recordada si sigue en la lista; si no, la primera (o "" si no hay ninguna). */
export function propiedadInicial(lista: readonly { id: string }[]): string {
  const recordada = propiedadRecordada();
  return (recordada && lista.some((p) => p.id === recordada) ? recordada : lista[0]?.id) ?? "";
}

/** Se llama al cambiar de copropiedad en cualquier pantalla. Si la dirección traía otra, se corrige para que recargar no la devuelva. */
export function recordarPropiedad(id: string): void {
  if (typeof window === "undefined" || !id) return;
  try {
    sessionStorage.setItem(CLAVE, id);
  } catch {
    /* sin almacenamiento: solo se pierde el recuerdo entre pantallas */
  }
  const url = new URL(window.location.href);
  const enLaDireccion = url.searchParams.get(PARAMETRO_PROPIEDAD);
  if (enLaDireccion && enLaDireccion !== id) {
    url.searchParams.set(PARAMETRO_PROPIEDAD, id);
    window.history.replaceState(null, "", url);
  }
}

/** Enlace a otra pantalla que abre con esta copropiedad. */
export function conPropiedad(ruta: string, id: string | null | undefined): string {
  return id ? `${ruta}${ruta.includes("?") ? "&" : "?"}${PARAMETRO_PROPIEDAD}=${encodeURIComponent(id)}` : ruta;
}
