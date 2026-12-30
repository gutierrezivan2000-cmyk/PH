import type { VentanaDePago } from "./epayco-ventana";

/**
 * Lado del navegador de la ventana de pago de ePayco: la descarga UNA sola vez y la abre. Lo usan Suscripción (el plan) y el portal del
 * residente (la administración). Lo normal es la ventana nueva, con una sesión que ya creó el servidor; la anterior queda de respaldo
 * (ver epayco-ventana.ts). Las dos ponen su API en `window.ePayco`, así que nunca conviven: al cambiar de una a otra se quita la primera.
 *
 * Si el script no llega (un bloqueador de anuncios, mala señal) la carga se olvida entera, incluida su etiqueta: el siguiente intento
 * empieza de cero. Antes el segundo intento encontraba la etiqueta ya fallida y se quedaba esperando un aviso que nunca llegaba.
 */
export type VersionEpayco = "nueva" | "clasica";
export const URL_EPAYCO: Record<VersionEpayco, string> = {
  nueva: "https://checkout.epayco.co/checkout-v2.js",
  clasica: "https://checkout.epayco.co/checkout.js",
};

const ID_SCRIPT = "epayco-checkout";
/** Si el script no carga ni falla en este tiempo se da por perdido (p. ej. una red que lo deja colgado). */
const ESPERA_CARGA_MS = 15_000;

type Ganchos = Partial<Record<"onCreated" | "onResponse" | "onErrors" | "onClosed", (dato?: unknown) => void>>;
export type ApiEpayco = {
  checkout: {
    configure: (config: { sessionId: string; type: "onpage"; test: boolean } | { key: string; test: boolean }) => {
      open: (datos?: Record<string, string>) => void;
      setHooks?: (g: Ganchos) => void;
    };
  };
};

declare global {
  interface Window {
    ePayco?: ApiEpayco;
  }
}

/** Lo que se le dice a la persona cuando la ventana no carga: casi siempre es un bloqueador. */
export const AVISO_EPAYCO_BLOQUEADO =
  "No pudimos abrir la ventana de pago de ePayco. Desactiva el bloqueador de anuncios en esta página, revisa tu conexión o prueba con otro navegador.";

let cargada: VersionEpayco | null = null;
let pendiente: { version: VersionEpayco; promesa: Promise<ApiEpayco> } | null = null;

/** Descarga la ventana de pago y devuelve su API. Si falla, rechaza y el siguiente llamado vuelve a intentarlo desde cero. */
export function cargarEpayco(version: VersionEpayco = "nueva", doc: Document = document, win: Window = window): Promise<ApiEpayco> {
  if (win.ePayco && cargada === version) return Promise.resolve(win.ePayco);
  if (pendiente?.version === version) return pendiente.promesa;

  const promesa = new Promise<ApiEpayco>((resolver, rechazar) => {
    doc.getElementById(ID_SCRIPT)?.remove();
    delete win.ePayco;
    cargada = null;
    const script = doc.createElement("script");
    const temporizador = win.setTimeout(() => fallar("tardó demasiado en cargar"), ESPERA_CARGA_MS);
    const terminar = () => {
      win.clearTimeout(temporizador);
      if (pendiente?.promesa === promesa) pendiente = null;
    };

    function fallar(motivo: string) {
      terminar();
      script.remove();
      rechazar(new Error(`No se pudo cargar ePayco: ${motivo}`));
    }

    script.id = ID_SCRIPT;
    script.src = URL_EPAYCO[version];
    script.async = true;
    script.addEventListener("load", () => {
      if (win.ePayco) {
        terminar();
        cargada = version;
        resolver(win.ePayco);
      } else fallar("cargó pero no expuso la API");
    }, { once: true });
    script.addEventListener("error", () => fallar("el navegador no pudo descargarlo"), { once: true });
    doc.body.appendChild(script);
  });
  pendiente = { version, promesa };
  return promesa;
}

/** La referencia de ePayco dentro de lo que devuelve la ventana, si viene. Su forma no está documentada: se busca y, si no está, null. */
export function referenciaDe(dato: unknown): string | null {
  if (!dato || typeof dato !== "object") return null;
  const d = dato as Record<string, unknown>;
  for (const clave of ["ref_payco", "x_ref_payco", "refPayco"]) {
    const v = d[clave];
    if ((typeof v === "string" || typeof v === "number") && /^[A-Za-z0-9-]{4,40}$/.test(String(v))) return String(v);
  }
  return referenciaDe(d.data);
}

/**
 * Abre la ventana. `alCerrar` recibe la referencia del pago si la persona alcanzó a hacerlo (ePayco suele llevarla él mismo a la página
 * de respuesta; esto cubre a quien cierra antes). `alFallar`, cuando la propia ventana avisa de un error.
 */
export async function abrirVentanaDePago(
  v: VentanaDePago,
  { alCerrar, alFallar }: { alCerrar?: (referencia: string | null) => void; alFallar?: () => void } = {},
): Promise<void> {
  if ("clasica" in v) {
    (await cargarEpayco("clasica")).checkout.configure({ key: v.clasica.llave, test: v.pruebas }).open(v.clasica.datos);
    return;
  }
  const ventana = (await cargarEpayco("nueva")).checkout.configure({ sessionId: v.sesion, type: "onpage", test: v.pruebas });
  let referencia: string | null = null;
  ventana.setHooks?.({
    onCreated: () => {},
    onResponse: (d) => { referencia = referenciaDe(d) ?? referencia; },
    onErrors: () => alFallar?.(),
    onClosed: () => alCerrar?.(referencia),
  });
  ventana.open();
}

/** Solo para las pruebas: olvida lo cargado. */
export function olvidarCargaEpayco(): void {
  pendiente = null;
  cargada = null;
}
