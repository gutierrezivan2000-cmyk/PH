/**
 * Fallos de dibujo del navegador que se registran en el servidor (POST /api/fallos-de-pantalla).
 *
 * Aquí se decide qué puede quedar en el registro: nombre del error, mensaje recortado, ruta sin parámetros ni tokens, y digest. Nunca
 * correos, nombres, contenido de mensajes ni parámetros de la dirección.
 *
 * La limpieza corre dos veces: en el navegador, para que un token ni siquiera salga de él, y en el servidor, porque el aviso lo puede
 * escribir quien quiera. Como también va al navegador, sin «lookbehind» en las expresiones regulares: Safari no lo entiende hasta la
 * versión 16.4 y no cargaría el archivo entero, justo en la pantalla de fallo.
 */

export type AvisoDeFallo = { nombre: string; mensaje: string; ruta: string; digest?: string };

/** Un aviso ya limpio no llega a 2 KB en el peor de los casos. */
export const MAX_BYTES_AVISO = 2 * 1024;
const MAX_MENSAJE = 200;
const MAX_RUTA = 200;
/** Lo que se examina de un mensaje enorme antes de recortarlo. */
const MAX_EXAMINADO = 2000;

const OCULTO = "[oculto]";

function texto(v: unknown): string {
  return typeof v === "string" ? v : "";
}

// ── Mensaje ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Un nombre de propiedad o una expresión del código: 'nombre', 'a.agente.cara'. Una palabra con mayúscula puede ser un nombre propio. */
const ES_CODIGO = /^(?:[\w$]{1,2}|[a-z_$][\w$]*|[\w$]+(?:\.[\w$]+)+)$/;

/** Texto entre comillas; sin cerrar, llega hasta el final. La simple solo abre si no es un apóstrofo («can't»). */
const ENTRE_COMILLAS = [
  /(^|[^\p{L}\p{N}])(')([^']*)('|$)/gu,
  /()(")([^"]*)("|$)/g,
  /()(`)([^`]*)(`|$)/g,
  /()(«)([^»]*)(»|$)/g,
  /()(“)([^”]*)(”|$)/g,
];

function limpiarMensaje(v: unknown): string {
  let m = texto(v).slice(0, MAX_EXAMINADO);
  // Un JSON que no se pudo leer viene citado en el error, con sus propias comillas dentro: fuera de la primera a la última.
  if (m.includes("JSON")) m = m.replace(/["'«“][\s\S]*["'»”]/, OCULTO);
  for (const comillas of ENTRE_COMILLAS) {
    m = m.replace(comillas, (todo: string, antes: string, abre: string, dentro: string, cierra: string) =>
      ES_CODIGO.test(dentro) ? todo : `${antes}${abre}${OCULTO}${cierra}`
    );
  }
  m = m
    .trim()
    // Solo la primera línea: en las demás React pone el texto que había en la pantalla.
    .split(/[\r\n\u2028\u2029]/)[0]
    .replace(/\p{C}/gu, " ")
    // Parámetros y fragmento de una dirección, completa o no; y los sueltos (?a=b, &a=b).
    .replace(/((?:https?:\/)?\/[^\s"'<>()?#]*)[?#][^\s"'<>]*/g, "$1")
    .replace(/[?&#][^\s"'<>=]+=[^\s"'<>]*/g, "")
    .replace(/(\/(?:u|verificar|certificados)\/)[^\s"'<>()/]+/gi, `$1${OCULTO}`)
    .replace(/[^\s"'<>(),;:=@]+(?:@|%40)[^\s"'<>(),;:=@]+/gi, OCULTO)
    // Tokens e identificadores: tiras largas que mezclan letras y números.
    .replace(/[\w-]{12,}/g, (tira) => (/\d/.test(tira) && /[a-z]/i.test(tira) ? OCULTO : tira))
    // Cédulas, celulares, cuentas.
    .replace(/\+?\d(?:[\s.-]?\d){5,}/g, OCULTO)
    .replace(/\s+/g, " ")
    .trim();
  if (!m) return "(sin mensaje)";
  // Se recorta al final: cortar antes podría dejar medio correo que ya no se reconoce.
  return m.length > MAX_MENSAJE ? `${m.slice(0, MAX_MENSAJE - 1)}…` : m;
}

// ── Ruta, nombre y digest ───────────────────────────────────────────────────────────────────────────────────────────────────

/** Después de estos tramos va un token que abre el portal o un certificado: /u/<token>, /verificar/<código>, /certificados/<id>. */
const ANTES_DE_UN_TOKEN = new Set(["u", "verificar", "certificados"]);

function limpiarRuta(v: unknown): string {
  const ruta = texto(v).split(/[?#]/)[0];
  if (!ruta.startsWith("/")) return "desconocida";
  const tramos = ruta.split("/").filter(Boolean);
  const limpios = tramos.map((tramo, i) =>
    ANTES_DE_UN_TOKEN.has(tramos[i - 1]?.toLowerCase()) || !/^[\w.~-]{1,80}$/.test(tramo) ? OCULTO : tramo
  );
  return `/${limpios.join("/")}`.slice(0, MAX_RUTA);
}

/** Deja un aviso en lo que se puede registrar. Lo que no tenga la forma esperada se descarta, no se corrige. */
export function limpiarAviso(crudo: { nombre?: unknown; mensaje?: unknown; ruta?: unknown; digest?: unknown }): AvisoDeFallo {
  const nombre = texto(crudo.nombre);
  // Next.js lo calcula como un número; los suyos propios son constantes en mayúsculas.
  const digest = texto(crudo.digest);
  return {
    nombre: /^[A-Za-z_$][\w$]{0,59}$/.test(nombre) ? nombre : "Error",
    mensaje: limpiarMensaje(crudo.mensaje),
    ruta: limpiarRuta(crudo.ruta),
    ...(/^[A-Z0-9_]{1,64}(?:@E\d{1,6})?$/.test(digest) ? { digest } : {}),
  };
}

// ── Registro ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** La línea que queda en el registro del servidor, o `null` si el cuerpo no es un aviso. Nunca lanza. */
export function lineaDeFallo(cuerpo: string): string | null {
  let json: unknown;
  try {
    json = JSON.parse(cuerpo);
  } catch {
    return null;
  }
  if (typeof json !== "object" || json === null) return null;
  const crudo = json as Record<string, unknown>;
  if (typeof crudo.nombre !== "string" && typeof crudo.mensaje !== "string") return null;
  const { nombre, mensaje, ruta, digest } = limpiarAviso(crudo);
  // El mensaje va al final: es el único campo de texto libre y así no se confunde con los otros.
  return `[fallo-de-pantalla] nombre=${nombre} ruta=${ruta}${digest ? ` digest=${digest}` : ""} mensaje=${mensaje}`;
}
