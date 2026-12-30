/**
 * Con qué se abre la ventana de pago de ePayco («Smart Checkout», checkout-v2.js). La sesión la crea el SERVIDOR con las dos llaves del
 * comercio y lleva el valor, la factura y las direcciones ya fijados: el navegador solo recibe su identificador y no puede cambiar nada.
 * Guía oficial: https://docs.davipay.com/docs/checkout-implementacion
 *
 * Si falta la llave privada (un administrador que conectó su cuenta antes de este cambio) o ePayco no crea la sesión, se abre la ventana
 * anterior (checkout.js), que solo necesita la pública. Nadie se queda sin poder pagar, y el motivo queda en el registro.
 */
const APIFY = "https://apify.epayco.co";
const ESPERA_MS = 8_000;

export type LlavesDePago = { publica: string; privada: string | null };

export type DatosDelPago = {
  factura: string;
  nombre: string;
  descripcion: string;
  /** Pesos colombianos, sin decimales. */
  monto: number;
  confirmacion: string;
  respuesta: string;
  extras?: Record<string, string>;
  comprador?: { nombre?: string | null; correo?: string | null };
};

/** Lo que recibe el navegador. Nunca lleva la llave privada ni la P_KEY. */
export type VentanaDePago = { pruebas: boolean } & ({ sesion: string } | { clasica: { llave: string; datos: Record<string, string> } });

type Respuesta = { estado: number; cuerpo: Record<string, unknown> | null };

async function pedir(ruta: string, autorizacion: string, cuerpo?: unknown): Promise<Respuesta | null> {
  try {
    const r = await fetch(`${APIFY}${ruta}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: autorizacion },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(ESPERA_MS),
      cache: "no-store",
    });
    const json: unknown = await r.json().catch(() => null);
    return { estado: r.status, cuerpo: json && typeof json === "object" ? (json as Record<string, unknown>) : null };
  } catch {
    return null;
  }
}

export type Acceso = { estado: "ok"; token: string } | { estado: "rechazadas" } | { estado: "sin_respuesta" };

/**
 * Entra a ePayco con las dos llaves. «rechazadas» solo si ePayco contestó y no las aceptó: una caída, un tiempo agotado o una página de
 * error que no es suya no dicen nada de las llaves.
 */
export async function entrarAEpayco(llaves: { publica: string; privada: string }): Promise<Acceso> {
  const r = await pedir("/login", `Basic ${Buffer.from(`${llaves.publica}:${llaves.privada}`).toString("base64")}`);
  if (!r || !r.cuerpo || r.estado >= 500 || r.estado === 429) return { estado: "sin_respuesta" };
  const token = r.cuerpo.token;
  return typeof token === "string" && token ? { estado: "ok", token } : { estado: "rechazadas" };
}

type Sesion = { sesion: string } | { motivo: string };

export async function crearSesion(llaves: { publica: string; privada: string }, p: DatosDelPago): Promise<Sesion> {
  const acceso = await entrarAEpayco(llaves);
  if (acceso.estado !== "ok") return { motivo: acceso.estado === "rechazadas" ? "ePayco no aceptó las llaves" : "ePayco no respondió al entrar" };

  const base = {
    checkout_version: "2",
    name: p.nombre,
    description: p.descripcion,
    currency: "COP",
    amount: p.monto,
    lang: "ES",
    country: "CO",
    invoice: p.factura,
    confirmation: p.confirmacion,
    response: p.respuesta,
    method: "POST",
    ...(p.extras ? { extras: p.extras } : {}),
  };
  // El nombre y el correo solo le ahorran a la persona escribirlos: si ePayco no los admite sin el resto de sus datos, se pide sin ellos.
  const comprador = { ...(p.comprador?.correo ? { email: p.comprador.correo } : {}), ...(p.comprador?.nombre ? { name: p.comprador.nombre } : {}) };
  let motivo = "";
  for (const cuerpo of Object.keys(comprador).length > 0 ? [{ ...base, billing: comprador }, base] : [base]) {
    const r = await pedir("/payment/session/create", `Bearer ${acceso.token}`, cuerpo);
    if (!r) return { motivo: "ePayco no respondió al crear la sesión" };
    const datos = r.cuerpo?.data as { sessionId?: unknown } | null | undefined;
    if (r.cuerpo?.success === true && typeof datos?.sessionId === "string" && /^[\w-]{8,128}$/.test(datos.sessionId)) return { sesion: datos.sessionId };
    // Solo el título de su respuesta: el detalle puede repetir los datos de quien paga.
    motivo = `ePayco no creó la sesión (${r.estado}${typeof r.cuerpo?.titleResponse === "string" ? `: ${r.cuerpo.titleResponse.slice(0, 120)}` : ""})`;
    if (r.estado >= 500) break;
  }
  return { motivo };
}

export async function prepararVentana(llaves: LlavesDePago, p: DatosDelPago, pruebas: boolean): Promise<VentanaDePago> {
  if (llaves.privada) {
    const r = await crearSesion({ publica: llaves.publica, privada: llaves.privada }, p);
    if ("sesion" in r) return { pruebas, sesion: r.sesion };
    console.error("[epayco] se abre la ventana de pago anterior", { factura: p.factura, motivo: r.motivo });
  } else {
    console.warn("[epayco] se abre la ventana de pago anterior", { factura: p.factura, motivo: "falta la llave privada" });
  }
  return {
    pruebas,
    clasica: {
      llave: llaves.publica,
      datos: {
        name: p.nombre, description: p.descripcion, invoice: p.factura, currency: "cop", amount: String(p.monto), tax_base: "0", tax: "0",
        country: "co", lang: "es", external: "false", confirmation: p.confirmacion, response: p.respuesta, ...p.extras,
        ...(p.comprador?.nombre ? { name_billing: p.comprador.nombre } : {}), ...(p.comprador?.correo ? { email_billing: p.comprador.correo } : {}),
      },
    },
  };
}
