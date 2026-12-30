import { seLeeEnBlanco } from "./marca";

// El acta y el informe: del formato con que escribe la IA a un documento HTML listo para imprimir o guardar en PDF.

const ES_CIFRA = /^[-+(]?\s*\$?\s*-?\d[\d.,]*\s*%?\)?$/;
const enLinea = (t: string) =>
  t.replace(/\*\*\*(.*?)\*\*\*/g, "<strong><em>$1</em></strong>").replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])/g, "$1<em>$2</em>");

/**
 * Deja una línea en blanco alrededor de cada título y de cada tabla. La conversión va por bloques separados por líneas en blanco, y la IA
 * suele escribir la tabla o la lista pegada al título: entonces todo el bloque salía crudo, con las barras y los asteriscos a la vista.
 */
function separarBloques(md: string): string {
  const L = md.replace(/\r\n?/g, "\n").split("\n");
  const salida: string[] = [];
  const esFila = (l: string | undefined) => Boolean(l && /^\s*\|/.test(l));
  L.forEach((l, i) => {
    const titulo = /^#{1,6}\s/.test(l);
    if ((titulo || (esFila(l) && !esFila(L[i - 1]))) && salida.length > 0) salida.push("");
    salida.push(l);
    if (titulo || (esFila(l) && !esFila(L[i + 1]))) salida.push("");
  });
  return salida.join("\n");
}

function parseMarkdownTable(tableBlock: string): string {
  const lines = tableBlock.trim().split("\n");
  if (lines.length < 2) return tableBlock;

  // Solo se descartan los vacíos de las barras de los EXTREMOS. El
  // `.filter(Boolean)` anterior también se comía las celdas vacías interiores,
  // y entonces las demás se corrían una columna a la izquierda: en una tabla
  // «Rubro | Presupuesto | Ejecutado | Saldo», la fila
  // `| Seguridad | 48.000.000 | | 48.000.000 |` salía con el SALDO impreso bajo
  // «Ejecutado». El informe mostraba cifras que decían algo distinto de la
  // verdad, que es el peor defecto posible en este producto.
  const parseRow = (line: string) => {
    const cells = line.split("|").map((c) => c.trim());
    if (cells.length > 0 && cells[0] === "") cells.shift();
    if (cells.length > 0 && cells[cells.length - 1] === "") cells.pop();
    return cells;
  };

  const headers = parseRow(lines[0]);
  // Skip separator line (line[1] is |---|---|)
  const bodyLines = lines.slice(2);

  // Las columnas de cifras se alinean a la derecha, con su encabezado: así se comparan de un vistazo.
  const filas = bodyLines.map(parseRow);
  const deCifras = headers.map((_, i) => {
    const conValor = filas.map((f) => (f[i] ?? "").replace(/\*\*/g, "").trim()).filter(Boolean);
    return i > 0 && conValor.length > 0 && conValor.every((c) => ES_CIFRA.test(c));
  });
  const clase = (i: number) => (deCifras[i] ? ' class="n"' : "");

  let html = '<table><thead><tr>';
  headers.forEach((h, i) => {
    html += `<th${clase(i)}>${enLinea(h)}</th>`;
  });
  html += '</tr></thead><tbody>';

  bodyLines.forEach((line) => {
    const cells = parseRow(line);
    if (cells.length === 0 || cells.every((c) => c === "")) return;
    html += '<tr>';
    // Se rellena hasta el ancho del encabezado para que una fila corta no
    // desalinee la tabla, y se recorta si trae de más.
    for (let i = 0; i < headers.length; i++) {
      const c = cells[i] ?? "";
      html += `<td${clase(i)}>${enLinea(c)}</td>`;
    }
    html += '</tr>';
  });

  html += '</tbody></table>';
  return html;
}

export function markdownToSimpleHtml(markdown: string, opciones: { textoYaEscapado?: boolean } = {}): string {
  // El texto se escapa ANTES de convertir el markdown: las marcas (**, #, -, |) no tienen
  // nada que escapar, así que el HTML que escriba la IA o un tercero queda como texto.
  // El acta ya escapa su propio texto (acta.ts): para ese caso se pasa `textoYaEscapado`.
  const fuente = opciones.textoYaEscapado ? markdown : esc(markdown);
  // Split into blocks by double newline
  const blocks = separarBloques(fuente).split(/\n\s*\n+/);
  const htmlBlocks: string[] = [];

  for (let i = 0; i < blocks.length; i++) {
    let block = blocks[i].trim();
    if (!block) continue;

    // Horizontal rules
    if (/^---+$/.test(block)) {
      htmlBlocks.push('<hr/>');
      continue;
    }

    // Tables: detect lines starting with |
    if (block.includes("|") && block.split("\n").length >= 2 && /^\|/.test(block.trim())) {
      htmlBlocks.push(parseMarkdownTable(block));
      continue;
    }

    // Headers
    const titulo = /^(#{1,6})\s+(.+?)\s*#*$/.exec(block);
    if (titulo) {
      const n = Math.min(3, titulo[1].length);
      htmlBlocks.push(`<h${n}>${enLinea(titulo[2])}</h${n}>`);
      continue;
    }

    block = enLinea(block);

    // Listas. Se recorre el bloque EN ORDEN en vez de filtrar solo las líneas
    // de viñeta: al filtrar, todo lo demás del bloque se perdía sin dejar
    // rastro — la frase que presenta la lista («Compromisos del Consejo
    // pendientes de ejecución:») y las sub-viñetas indentadas desaparecían del
    // informe, cifras incluidas.
    const VINETA = /^\s*[-*]\s+(.*)$/;
    const NUMERAL = /^\s*\d+[.)]\s+(.*)$/;
    const lineas = block.split("\n");
    if (lineas.some((l) => VINETA.test(l) || NUMERAL.test(l))) {
      const partes: string[] = [];
      let items: string[] = [];
      let tipo: "ul" | "ol" | null = null;
      let sueltas: string[] = [];

      const cerrarLista = () => {
        if (tipo && items.length > 0) partes.push(`<${tipo}>${items.join("")}</${tipo}>`);
        items = [];
        tipo = null;
      };
      const cerrarParrafo = () => {
        if (sueltas.length > 0) {
          partes.push(`<p>${sueltas.join("<br/>")}</p>`);
          sueltas = [];
        }
      };

      for (const l of lineas) {
        const vin = l.match(VINETA);
        const num = !vin ? l.match(NUMERAL) : null;
        if (vin || num) {
          const nuevoTipo: "ul" | "ol" = vin ? "ul" : "ol";
          cerrarParrafo();
          if (tipo && tipo !== nuevoTipo) cerrarLista();
          tipo = nuevoTipo;
          // La indentación de las sub-viñetas se conserva como sangría: no hay
          // anidamiento real, pero el texto ya no se pierde.
          const sangrada = /^\s{2,}/.test(l);
          items.push(`<li${sangrada ? ' style="margin-left:1.2em"' : ""}>${(vin ? vin[1] : num![1]).trim()}</li>`);
        } else if (l.trim()) {
          cerrarLista();
          sueltas.push(l.trim());
        }
      }
      cerrarLista();
      cerrarParrafo();
      htmlBlocks.push(partes.join(""));
      continue;
    }

    // Regular paragraph
    block = block.replace(/\n/g, "<br/>");
    htmlBlocks.push(`<p>${block}</p>`);
  }

  return htmlBlocks.join("\n");
}

export interface PdfDocumentData {
  title: string;
  propertyName: string;
  period: string;
  content: string;
  type: "informe" | "acta";
  /** Optional per-administrator branding shown in the header/footer. */
  companyName?: string | null;
  logoUrl?: string | null;
  brandColor?: string | null;
  /**
   * `content` ya viene con sus `&`, `<` y `>` escapados (lo hace el acta de reuniones).
   * Sin esta marca, el contenido se escapa aquí: informes y actas generados por la IA o
   * redactados por terceros no pueden meter HTML ni scripts en el documento.
   */
  textoYaEscapado?: boolean;
}

// Accept only a safe hex color for the brand accent (defends the inlined CSS).
function safeHex(c?: string | null): string | null {
  if (!c) return null;
  return /^#[0-9a-fA-F]{6}$/.test(c.trim()) ? c.trim() : null;
}

/**
 * Escapa los campos de METADATOS (título, propiedad, periodo, empresa) antes de
 * interpolarlos. `content` también se escapa (ver `markdownToSimpleHtml`), salvo
 * que venga marcado como ya escapado.
 *
 * Hacía falta por dos vías: el nombre de la propiedad lo escribe el propio
 * administrador, y en el modo demo /api/demo/files toma ese nombre del query
 * param `?p=` y devuelve el resultado como text/html — un XSS reflejado sin
 * autenticación.
 */
function esc(v: string): string {
  return v
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Sin color propio, el documento sale en el azul de SOPH.IA. */
const AZUL_NOCHE = "#1C3160";

export function generatePdfHtml(data: PdfDocumentData): string {
  const { content, type } = data;
  const title = esc(data.title);
  const propertyName = esc(data.propertyName);
  const period = esc(data.period);
  const contentHtml = markdownToSimpleHtml(content, { textoYaEscapado: data.textoYaEscapado });

  const marca = safeHex(data.brandColor) ?? AZUL_NOCHE;
  // El color de la empresa puede ser muy claro: para textos se usa solo si se lee sobre blanco; si no, el azul noche.
  const tinta = seLeeEnBlanco(marca) ? marca : AZUL_NOCHE;
  const logo = data.logoUrl && /^https:\/\//.test(data.logoUrl) ? encodeURI(data.logoUrl) : null;
  const company = esc((data.companyName || "").trim());
  const fecha = new Date().toLocaleDateString("es-CO", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Bogota" });
  // El contenido suele empezar repitiendo el título: con el membrete, sobraba.
  const cuerpo = sinTituloRepetido(contentHtml, title);

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}, ${propertyName}</title>
  <style>
    /* Un documento formal: letra de lectura para el texto; la de los títulos y las cifras, para lo que se busca de un vistazo. */
    @import url('https://fonts.googleapis.com/css2?family=Sofia+Sans+Semi+Condensed:wght@600;700&family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&display=swap');

    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    :root { --tinta: ${tinta}; --marca: ${marca}; --titulos: 'Sofia Sans Semi Condensed', 'Arial Narrow', Arial, sans-serif; --texto: 'Source Serif 4', Georgia, 'Times New Roman', serif; }
    body { font-family: var(--texto); font-size: 16px; line-height: 1.58; color: #1C2333; background: #E9ECF2; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .page { max-width: 816px; margin: 28px auto 56px; padding: 72px 80px 64px; background: #fff; }

    /* membrete */
    .membrete { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding-bottom: 18px; border-bottom: 2px solid var(--marca); }
    .membrete img { display: block; max-width: 220px; max-height: 56px; object-fit: contain; }
    .membrete p { font: 600 16px/1.3 var(--titulos); color: #1C2333; }
    .membrete p:only-child { font-size: 19px; }
    .portada { margin: 36px 0 32px; }
    .portada h1 { font: 700 38px/1.06 var(--titulos); letter-spacing: -.01em; color: var(--tinta); text-wrap: balance; }
    .portada dl { display: flex; flex-wrap: wrap; gap: 6px 36px; margin-top: 18px; }
    .portada dt { font: 600 13.5px/1.4 var(--titulos); color: #5A6478; }
    .portada dd { font-size: 16px; line-height: 1.35; }

    /* texto */
    h1, h2, h3, h4 { font-family: var(--titulos); color: var(--tinta); text-wrap: balance; break-after: avoid; }
    h1 { margin: 36px 0 10px; font-size: 27px; font-weight: 700; line-height: 1.15; }
    h2 { margin: 34px 0 8px; font-size: 23px; font-weight: 700; line-height: 1.2; }
    h3 { margin: 24px 0 4px; font-size: 18.5px; font-weight: 700; line-height: 1.25; color: #1C2333; }
    p { margin: 0 0 12px; text-wrap: pretty; orphans: 3; widows: 3; }
    ul, ol { margin: 4px 0 14px 24px; }
    li { margin-bottom: 6px; padding-left: 4px; }
    li::marker { font-family: var(--titulos); font-weight: 700; color: var(--tinta); }
    strong { font-weight: 700; }
    hr { margin: 26px 0; border: 0; border-top: 1px solid #CDD3DF; }

    /* tablas: reglas horizontales y cifras alineadas */
    table { width: 100%; margin: 14px 0 22px; border-collapse: collapse; font-size: 14.5px; line-height: 1.4; font-variant-numeric: tabular-nums lining-nums; }
    thead { display: table-header-group; }
    thead th { padding: 8px 12px 8px 0; border-bottom: 1.5px solid var(--tinta); font: 700 14.5px/1.3 var(--titulos); text-align: left; vertical-align: bottom; color: var(--tinta); }
    tbody td { padding: 8px 12px 8px 0; border-bottom: 1px solid #DDE1EA; vertical-align: top; }
    tr { break-inside: avoid; }
    th:last-child, td:last-child { padding-right: 0; }
    th.n, td.n { text-align: right; white-space: nowrap; }

    .cierre { margin-top: 48px; padding-top: 14px; border-top: 1px solid #CDD3DF; font-size: 13px; line-height: 1.45; color: #5A6478; }

    /* barra para descargar: solo en pantalla */
    .download-bar { position: sticky; top: 0; z-index: 10; display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 10px 24px; background: #0C1428; color: #F0F3FA; font: 600 16px/1.3 var(--titulos); }
    .download-bar button { flex: none; min-height: 44px; padding: 0 20px; border: 0; border-radius: 10px; background: #FFC53D; color: #241700; font: 700 16px/1 var(--titulos); cursor: pointer; }
    .download-bar button:hover { background: #FFD05F; }
    .download-bar button:focus-visible { outline: 3px solid #fff; outline-offset: 2px; }

    @media (max-width: 700px) {
      .page { margin: 0; padding: 28px 20px 40px; }
      .portada h1 { font-size: 30px; }
      .download-bar { padding: 10px 16px; }
      table { display: block; overflow-x: auto; }
    }
    @page { size: letter; margin: 20mm 20mm 22mm; @bottom-left { content: "${paraCss(data.propertyName)}"; font: 9pt Georgia, serif; color: #5A6478; } @bottom-right { content: "Página " counter(page) " de " counter(pages); font: 9pt Georgia, serif; color: #5A6478; } }
    @media print {
      body { font-size: 11pt; background: #fff; }
      .page { max-width: none; margin: 0; padding: 0; }
      .download-bar { display: none !important; }
      .portada { margin-top: 24px; }
    }
  </style>
</head>
<body>
  <div class="download-bar">
    <span>${title}, ${propertyName}</span>
    <button onclick="window.print()">Descargar PDF</button>
  </div>
  <div class="page">
    ${logo || company ? `<div class="membrete">${logo ? `<img src="${logo}" alt="${company || "Logo de la administración"}" />` : ""}${company ? `<p>${company}</p>` : ""}</div>` : ""}
    <header class="portada">
      <h1>${title}</h1>
      <dl>
        <div><dt>Copropiedad</dt><dd>${propertyName}</dd></div>
        <div><dt>Periodo</dt><dd>${period}</dd></div>
        <div><dt>Fecha del documento</dt><dd>${fecha}</dd></div>
      </dl>
    </header>
    ${cuerpo}
    <p class="cierre">${company ? `Preparado por ${company} con SOPH.IA.` : "Preparado con SOPH.IA."} Revisa el contenido antes de firmarlo o enviarlo.</p>
  </div>
</body>
</html>`;
}

/** Quita el primer encabezado del contenido cuando solo repite el título del documento («ACTA DE REUNIÓN…»). */
export function sinTituloRepetido(html: string, titulo: string): string {
  const plano = (t: string) => t.replace(/<[^>]+>/g, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const m = /^\s*<h[12][^>]*>([\s\S]*?)<\/h[12]>/.exec(html);
  return m && plano(m[1]) === plano(titulo) ? html.slice(m[0].length) : html;
}

/** Un nombre dentro de `content: "…"`: ni comillas, ni barras, ni saltos, ni nada que pueda cerrar la hoja de estilos. */
const paraCss = (t: string) => t.replace(/["\\<>\r\n]/g, " ").slice(0, 90);
