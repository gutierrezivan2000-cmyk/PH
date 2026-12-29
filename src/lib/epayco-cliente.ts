/**
 * Lado del navegador del checkout de ePayco: carga checkout.js UNA sola vez y da acceso a su API. Lo usan Suscripción (el plan) y el
 * portal del residente (la administración).
 *
 * Si el script no llega (un bloqueador de anuncios, mala señal) la carga se olvida entera, incluida su etiqueta: el siguiente intento
 * empieza de cero. Antes el segundo intento encontraba la etiqueta ya fallida y se quedaba esperando un aviso que nunca llegaba.
 */
export const URL_CHECKOUT_EPAYCO = "https://checkout.epayco.co/checkout.js";

const ID_SCRIPT = "epayco-checkout";
/** Si el script no carga ni falla en este tiempo se da por perdido (p. ej. una red que lo deja colgado). */
const ESPERA_CARGA_MS = 15_000;

export type ApiEpayco = {
  checkout: {
    configure: (config: { key: string; test: boolean }) => { open: (datos: Record<string, string>) => void };
  };
};

declare global {
  interface Window {
    ePayco?: ApiEpayco;
  }
}

/** Lo que se le dice a la persona cuando checkout.js no carga: casi siempre es un bloqueador. */
export const AVISO_EPAYCO_BLOQUEADO =
  "No pudimos abrir la ventana de pago de ePayco. Desactiva el bloqueador de anuncios en esta página, revisa tu conexión o prueba con otro navegador.";

let pendiente: Promise<ApiEpayco> | null = null;

/** Carga checkout.js y devuelve la API. Si falla, rechaza y el siguiente llamado vuelve a intentarlo desde cero. */
export function cargarEpayco(doc: Document = document, win: Window = window): Promise<ApiEpayco> {
  if (win.ePayco) return Promise.resolve(win.ePayco);
  if (pendiente) return pendiente;

  pendiente = new Promise<ApiEpayco>((resolver, rechazar) => {
    doc.getElementById(ID_SCRIPT)?.remove();
    const script = doc.createElement("script");
    const temporizador = win.setTimeout(() => fallar("tardó demasiado en cargar"), ESPERA_CARGA_MS);

    function fallar(motivo: string) {
      win.clearTimeout(temporizador);
      pendiente = null;
      script.remove();
      rechazar(new Error(`No se pudo cargar ePayco: ${motivo}`));
    }

    script.id = ID_SCRIPT;
    script.src = URL_CHECKOUT_EPAYCO;
    script.async = true;
    script.addEventListener("load", () => {
      win.clearTimeout(temporizador);
      if (win.ePayco) {
        pendiente = null;
        resolver(win.ePayco);
      } else fallar("cargó pero no expuso la API");
    }, { once: true });
    script.addEventListener("error", () => fallar("el navegador no pudo descargarlo"), { once: true });
    doc.body.appendChild(script);
  });
  return pendiente;
}

/** Solo para las pruebas: olvida una carga en curso. */
export function olvidarCargaEpayco(): void {
  pendiente = null;
}
