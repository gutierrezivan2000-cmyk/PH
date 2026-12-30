import PptxGenJS from "pptxgenjs";
import { seLeeEnBlanco } from "./marca";
import type { PresentationData } from "./slide-parser";

const NOCHE = "1C3160";
const TEXTO = "1C2333";
const GRIS = "5A6478";
/** Letra que está en cualquier computador con Office o Google Slides. */
const LETRA = "Calibri";

/** La presentación del informe: fondo blanco, el título manda y el color es el de quien administra (si se lee). 16:9, 10 × 5,63 pulgadas. */
export async function generatePptx(data: PresentationData, marca: { color?: string | null; empresa?: string | null } = {}): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.author = marca.empresa || "SOPH.IA";
  pptx.title = `${data.title}, ${data.propertyName}`;
  const propio = marca.color && /^#[0-9a-fA-F]{6}$/.test(marca.color) && seLeeEnBlanco(marca.color) ? marca.color.slice(1).toUpperCase() : NOCHE;

  const portada = pptx.addSlide();
  portada.background = { color: propio };
  portada.addText(data.title, { x: 0.7, y: 1.35, w: 8.6, h: 1.2, fontFace: LETRA, fontSize: 48, bold: true, color: "FFFFFF", align: "left", valign: "bottom", margin: 0, fit: "shrink" });
  portada.addText(data.propertyName, { x: 0.7, y: 2.7, w: 8.6, h: 0.6, fontFace: LETRA, fontSize: 24, color: "FFFFFF", align: "left", valign: "top", margin: 0, fit: "shrink" });
  portada.addText([data.period, marca.empresa].filter(Boolean).join(", "), { x: 0.7, y: 4.75, w: 8.6, h: 0.35, fontFace: LETRA, fontSize: 14, color: "FFFFFF", align: "left", margin: 0 });

  data.slides.forEach((d, i) => {
    const h = pptx.addSlide();
    h.background = { color: "FFFFFF" };
    h.addText(d.title, { x: 0.6, y: 0.35, w: d.parte ? 7.6 : 8.8, h: 0.75, fontFace: LETRA, fontSize: 26, bold: true, color: propio, align: "left", valign: "middle", margin: 0, fit: "shrink" });
    if (d.parte) h.addText(d.parte, { x: 8.3, y: 0.35, w: 1.1, h: 0.75, fontFace: LETRA, fontSize: 12, color: GRIS, align: "right", valign: "middle", margin: 0 });

    if (d.tabla) {
      const columnas = Math.max(...d.tabla.map((f) => f.length));
      const cuerpo = d.tabla.slice(1);
      const deCifras = Array.from({ length: columnas }, (_, c) => c > 0 && cuerpo.some((f) => f[c]) && cuerpo.every((f) => !f[c] || /^[-+(]?\s*\$?\s*-?\d[\d.,]*\s*%?\)?$/.test(f[c])));
      const filas = d.tabla.map((f, n) =>
        Array.from({ length: columnas }, (_, c) => {
          const texto = f[c] ?? "";
          const cifra = deCifras[c];
          return {
            text: texto,
            options: { bold: n === 0, color: n === 0 ? propio : TEXTO, align: cifra ? ("right" as const) : ("left" as const), border: [{ type: "none" as const }, { type: "none" as const }, { type: "solid" as const, pt: n === 0 ? 1.5 : 0.5, color: n === 0 ? propio : "CDD3DF" }, { type: "none" as const }] as [PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps, PptxGenJS.BorderProps] },
          };
        }),
      );
      h.addTable(filas, { x: 0.6, y: 1.3, w: 8.8, fontFace: LETRA, fontSize: columnas > 5 ? 11 : 13, valign: "middle", margin: [0.05, 0.08, 0.05, 0.08], autoPage: false });
    }
    if (d.renglones) {
      const arriba = d.tabla ? 1.3 + d.tabla.length * 0.33 + 0.25 : 1.25;
      h.addText(
        d.renglones.map((r) => ({
          text: r.texto,
          options: {
            fontSize: r.tipo === "subtitulo" ? 17 : 16, bold: r.tipo === "subtitulo", color: TEXTO, breakLine: true as const, paraSpaceAfter: 7,
            ...(r.tipo === "punto" ? { bullet: { characterCode: "2022", indent: 16 } } : {}),
          },
        })),
        { x: 0.6, y: arriba, w: 8.8, h: 4.95 - arriba, fontFace: LETRA, valign: "top", align: "left", margin: 0, fit: "shrink" },
      );
    }
    h.addText(`${data.propertyName}, ${data.period}`, { x: 0.6, y: 5.15, w: 7.6, h: 0.3, fontFace: LETRA, fontSize: 10.5, color: GRIS, align: "left", margin: 0 });
    h.addText(String(i + 2), { x: 8.6, y: 5.15, w: 0.8, h: 0.3, fontFace: LETRA, fontSize: 10.5, color: GRIS, align: "right", margin: 0 });
  });

  // Generate the PPTX binary — try multiple output strategies for serverless compat
  let buffer: Buffer;
  try {
    const output = await pptx.write({ outputType: "nodebuffer" });
    buffer = Buffer.isBuffer(output) ? output : Buffer.from(output as ArrayBuffer);
  } catch (e) {
    console.warn("[pptx-generator] nodebuffer failed:", e instanceof Error ? e.message : String(e));
    try {
      const output = await pptx.write({ outputType: "uint8array" });
      buffer = Buffer.from(output as Uint8Array);
    } catch (e2) {
      console.warn("[pptx-generator] uint8array failed:", e2 instanceof Error ? e2.message : String(e2));
      // Last resort: base64
      const output = await pptx.write({ outputType: "base64" });
      buffer = Buffer.from(output as string, "base64");
    }
  }

  if (buffer.length === 0) {
    throw new Error("PPTX generation produced empty buffer");
  }

  return buffer;
}
