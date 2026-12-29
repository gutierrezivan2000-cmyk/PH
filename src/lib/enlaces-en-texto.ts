/**
 * Los enlaces de un texto plano (la respuesta del chat de soporte), para pintarlos como enlaces. Devuelve trozos, nunca HTML: React los
 * dibuja y no hay nada que inyectar. Solo https, correos y rutas propias (/dashboard/…): un «javascript:» se queda como texto.
 */
export type Trozo = { tipo: "texto"; texto: string } | { tipo: "enlace"; texto: string; href: string; externo: boolean };

const ENLACE = /https:\/\/[^\s<>"«»()]+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+|(?<![\w/])\/dashboard(?:\/[\w-]+)*(?:#[\w-]+)?/g;

export function trozosConEnlaces(texto: string): Trozo[] {
  const salida: Trozo[] = [];
  let desde = 0;
  for (const m of texto.matchAll(ENLACE)) {
    // El punto final de la frase no es parte de la dirección.
    const crudo = m[0].replace(/[.,;:!?]+$/, "");
    if (!crudo) continue;
    if (m.index > desde) salida.push({ tipo: "texto", texto: texto.slice(desde, m.index) });
    const interno = crudo.startsWith("/");
    const correo = !interno && !crudo.startsWith("https://");
    salida.push({ tipo: "enlace", texto: crudo, href: correo ? `mailto:${crudo}` : crudo, externo: !interno && !correo });
    desde = m.index + crudo.length;
  }
  if (desde < texto.length) salida.push({ tipo: "texto", texto: texto.slice(desde) });
  return salida;
}
