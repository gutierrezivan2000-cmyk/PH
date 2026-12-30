/**
 * Del informe (en el formato con que lo escribe la IA) a las diapositivas. Puro y sin dependencias pesadas.
 *
 * Regla: no se pierde nada. Lo que no cabe en una diapositiva sigue en otra con el mismo título. Antes se cortaba a 500 caracteres, se
 * quedaban solo 10 puntos por sección, las líneas de más de 200 letras desaparecían y las tablas salían como texto con barras.
 */
import { markdownABloques, type Bloque } from "@/lib/markdown-a-bloques";

export type RenglonDeDiapositiva = { tipo: "punto" | "parrafo" | "subtitulo"; texto: string };

export interface SlideData {
  title: string;
  /** «2 de 3» cuando la sección ocupa varias diapositivas. */
  parte?: string;
  renglones?: RenglonDeDiapositiva[];
  /** La primera fila es el encabezado. Si además hay renglones, van debajo. */
  tabla?: string[][];
}

export interface PresentationData {
  title: string;
  propertyName: string;
  period: string;
  slides: SlideData[];
}

const LETRAS_POR_LINEA = 88;
const LINEAS_POR_DIAPOSITIVA = 11;
const FILAS_POR_TABLA = 9;

const lineas = (r: RenglonDeDiapositiva) => Math.ceil(r.texto.length / LETRAS_POR_LINEA) + (r.tipo === "subtitulo" ? 0.6 : 0.35);

/** Un párrafo que no cabe entero en una diapositiva se parte por frases (y una frase enorme, por palabras). */
function partir(r: RenglonDeDiapositiva): RenglonDeDiapositiva[] {
  const tope = LETRAS_POR_LINEA * 5;
  if (r.texto.length <= tope) return [r];
  const trozos: string[] = [];
  let actual = "";
  const sumar = (t: string) => {
    if (actual && actual.length + t.length + 1 > tope) { trozos.push(actual); actual = t; }
    else actual = actual ? `${actual} ${t}` : t;
  };
  for (const frase of r.texto.split(/(?<=[.!?;:])\s+/)) (frase.length > tope ? frase.split(/\s+/) : [frase]).forEach(sumar);
  if (actual) trozos.push(actual);
  return trozos.map((texto) => ({ ...r, texto }));
}

function diapositivasDe(titulo: string, bloques: Bloque[]): SlideData[] {
  const salida: SlideData[] = [];
  let renglones: RenglonDeDiapositiva[] = [];
  const cerrar = () => {
    const previa = salida.at(-1);
    // La frase que comenta una tabla corta va debajo de ella, no sola en otra diapositiva.
    if (previa?.tabla && !previa.renglones && renglones.length > 0 && previa.tabla.flat().every((c) => c.length <= 32) && previa.tabla.length * 1.3 + renglones.reduce((n, x) => n + lineas(x), 0) <= LINEAS_POR_DIAPOSITIVA) previa.renglones = renglones;
    else if (renglones.length > 0) salida.push({ title: titulo, renglones });
    renglones = [];
  };
  for (const b of bloques) {
    if (b.tipo === "tabla") {
      cerrar();
      const [cabeza, ...filas] = b.filas;
      for (let i = 0; i < Math.max(1, filas.length); i += FILAS_POR_TABLA) salida.push({ title: titulo, tabla: [cabeza, ...filas.slice(i, i + FILAS_POR_TABLA)] });
      continue;
    }
    const nuevos = partir({ tipo: b.tipo === "titulo" ? "subtitulo" : b.tipo, texto: b.texto.replace(/\s*\n\s*/g, " ").trim() });
    for (const r of nuevos) {
      const ocupado = renglones.reduce((n, x) => n + lineas(x), 0);
      if (renglones.length > 0 && ocupado + lineas(r) > LINEAS_POR_DIAPOSITIVA) {
        // Un subtítulo no se queda solo al final de una diapositiva.
        const suelto = renglones.length > 1 && renglones[renglones.length - 1].tipo === "subtitulo" ? renglones.pop() : undefined;
        cerrar();
        if (suelto) renglones.push(suelto);
      }
      renglones.push(r);
    }
  }
  cerrar();
  return salida.length > 1 ? salida.map((s, i) => ({ ...s, parte: `${i + 1} de ${salida.length}` })) : salida;
}

export function parseMarkdownToSlides(markdown: string, propertyName: string, period: string): PresentationData {
  const limpio = markdown.trim().replace(/^```(?:markdown|md)?\s*\n?/i, "").replace(/\n?```\s*$/, "");
  const bloques = markdownABloques(limpio);
  // Las secciones son los «##»; si el informe no los trae, el primer nivel que use.
  const nivel = [2, 1, 3, 4, 5, 6].find((n) => bloques.some((b) => b.tipo === "titulo" && b.nivel === n));
  const secciones: { titulo: string; bloques: Bloque[] }[] = [{ titulo: nivel ? "Introducción" : "Resumen de gestión", bloques: [] }];
  for (const b of bloques) {
    if (b.tipo === "titulo" && b.nivel === nivel) secciones.push({ titulo: b.texto, bloques: [] });
    // Un título por encima del nivel de las secciones es el del documento: ya va en la portada.
    else if (!(b.tipo === "titulo" && nivel !== undefined && b.nivel < nivel)) secciones[secciones.length - 1].bloques.push(b);
  }
  return { title: "Informe de gestión", propertyName, period, slides: secciones.flatMap((s) => diapositivasDe(s.titulo, s.bloques)) };
}
