/**
 * El formato con que escriben los agentes, en piezas que un PDF o un texto plano pueden pintar: títulos, párrafos, puntos y tablas. La
 * conversación exportada salía con los asteriscos y las barras a la vista. Cubre lo que ellos usan; lo que no reconoce queda como párrafo.
 */
export type Bloque = { tipo: "titulo"; nivel: number; texto: string } | { tipo: "parrafo"; texto: string } | { tipo: "punto"; marca: string; texto: string } | { tipo: "tabla"; filas: string[][] };

/** Quita las marcas de dentro de una línea: negrita, cursiva, código, tachado y enlaces (queda el texto y, si aporta, la dirección). */
export function sinMarcas(t: string): string {
  return t
    .replace(/!?\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (_, texto: string, url: string) => (!texto || texto === url || !/^https?:/.test(url) ? texto || url : `${texto} (${url})`))
    .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "$2")
    .replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, "$1$2")
    .replace(/(^|[^\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])/g, "$1$2")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/`([^`]+)`/g, "$1");
}

const celdas = (l: string) => l.trim().replace(/^\||\|$/g, "").split("|").map((c) => sinMarcas(c.trim()));
const esSeparador = (l: string | undefined) => Boolean(l && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l) && l.includes("|"));

export function markdownABloques(texto: string): Bloque[] {
  const lineas = texto.replace(/\r\n?/g, "\n").split("\n");
  const r: Bloque[] = [];
  let parrafo: string[] = [];
  const cerrar = () => { if (parrafo.length > 0) r.push({ tipo: "parrafo", texto: sinMarcas(parrafo.join("\n")) }); parrafo = []; };
  for (let i = 0; i < lineas.length; i++) {
    const l = lineas[i];
    if (l.includes("|") && esSeparador(lineas[i + 1])) {
      cerrar();
      const filas = [celdas(l)];
      for (i += 2; i < lineas.length && lineas[i].includes("|"); i++) filas.push(celdas(lineas[i]));
      i--;
      r.push({ tipo: "tabla", filas });
      continue;
    }
    const titulo = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/.exec(l);
    const punto = /^(\s*)([-*•]|\d+[.)])\s+(.+)$/.exec(l);
    if (!l.trim() || /^\s*([-*_])(\s*\1){2,}\s*$/.test(l) || /^\s*```/.test(l)) cerrar();
    else if (titulo) { cerrar(); r.push({ tipo: "titulo", nivel: titulo[1].length, texto: sinMarcas(titulo[2]) }); }
    else if (punto) { cerrar(); r.push({ tipo: "punto", marca: /\d/.test(punto[2]) ? punto[2] : "•", texto: sinMarcas(punto[3]) }); }
    else parrafo.push(l.replace(/^\s*>\s?/, ""));
  }
  cerrar();
  return r;
}

export function bloquesATexto(bloques: Bloque[]): string {
  return bloques
    .map((b, i) => {
      const t = b.tipo === "tabla" ? b.filas.map((f) => f.join(" | ")).join("\n") : b.tipo === "punto" ? `${b.marca} ${b.texto}` : b.texto;
      return (i === 0 ? "" : b.tipo === "punto" && bloques[i - 1].tipo === "punto" ? "\n" : "\n\n") + t;
    })
    .join("");
}
