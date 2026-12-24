/**
 * Direcciones de correo de residentes: qué se puede mandar y qué no (puro, con pruebas).
 *
 * Existe porque el proveedor rechaza el LOTE completo (hasta 100 destinatarios) si una sola dirección está mal escrita: un
 * «ana..perez@x.com» en el directorio dejaba a 99 vecinos sin el comunicado.
 */
const MAX = 254;
const DIRECCION = /^[a-z0-9_%+-]+(?:\.[a-z0-9_%+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/;
const DENTRO_DE_UN_TEXTO = /[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,255}\.[a-z]{2,24}/;

/** La dirección limpia (recortada y en minúsculas) o null si no se le puede escribir. */
export function correoEnviable(valor: unknown): string | null {
  if (typeof valor !== "string") return null;
  const c = valor.trim().toLowerCase();
  return c.length <= MAX && DIRECCION.test(c) ? c : null;
}

/** El primer correo dentro de un texto libre («ana@x.com / 300 123 4567»), o null si no hay ninguno. */
export function correoEnTexto(texto: unknown): string | null {
  if (typeof texto !== "string") return null;
  const m = texto.slice(0, 500).toLowerCase().match(DENTRO_DE_UN_TEXTO);
  return m ? correoEnviable(m[0]) : null;
}

/** Reparte el directorio: a quién se le escribe (sin repetir) y qué direcciones están mal escritas. */
export function separarCorreos(valores: (string | null | undefined)[]): { enviables: string[]; malEscritos: string[] } {
  const enviables = new Set<string>();
  const malEscritos = new Set<string>();
  for (const v of valores) {
    if (!v?.trim()) continue;
    const c = correoEnviable(v);
    if (c) enviables.add(c);
    else malEscritos.add(v.trim());
  }
  return { enviables: [...enviables], malEscritos: [...malEscritos] };
}
