import { MAX_IMAGE_BYTES, MAX_IMAGE_MB_LABEL, isImageMediaType } from "@/lib/chat-limits";
import { esAudio, formatoTamano, tipoDeArchivo } from "@/lib/upload-limits";

export const MAX_ADJUNTOS = 5;
const MAX_BYTES = 10 * 1024 * 1024;
/** Lo que el servidor sabe leer en el chat (ver lib/parse-attachment.ts). */
export const ACEPTA = ".pdf,.docx,.xlsx,.xls,.csv,.txt,.jpg,.jpeg,.png,.webp,.mp3,.wav,.ogg,.m4a,.webm";
const LEGIBLES = new Set(ACEPTA.split(",").map((e) => e.slice(1)));

/** Peso como se escribe en español: «8,7 KB». */
export const peso = (bytes: number): string => formatoTamano(bytes).replace(".", ",").replace(" ", "\u00a0");

/**
 * Separa lo que se puede mandar de lo que no, y dice por qué. Se revisa ANTES de subir: una foto o una grabación que pasa del tope se subía
 * entera, gastaba datos y espacio, y el agente nunca la leía.
 */
export function revisarArchivos(archivos: File[], yaHay: number): { validos: File[]; avisos: string[] } {
  const validos: File[] = [];
  const avisos: string[] = [];
  for (const f of archivos) {
    const extension = (f.name.split(".").pop() ?? "").toLowerCase();
    const tipo = tipoDeArchivo(f);
    if (tipo.startsWith("image/") && !isImageMediaType(tipo)) avisos.push(`${f.name}: usa JPG, PNG o WEBP.`);
    else if (tipo.startsWith("image/") && f.size > MAX_IMAGE_BYTES) avisos.push(`${f.name}: la imagen pasa de ${MAX_IMAGE_MB_LABEL}. Tómala con menos resolución.`);
    else if (!tipo.startsWith("image/") && !LEGIBLES.has(extension)) avisos.push(`${f.name}: no sé leer ese formato. Usa PDF, Word (.docx), Excel, texto, imagen o audio.`);
    else if (f.size > MAX_BYTES) avisos.push(esAudio(f.name) ? `${f.name}: pasa de 10 MB. Para grabaciones largas usa Reuniones.` : `${f.name}: pasa de 10 MB. Divídelo o súbelo en Propiedades.`);
    else if (f.size === 0) avisos.push(`${f.name}: está vacío.`);
    else if (yaHay + validos.length >= MAX_ADJUNTOS) { avisos.push(`Puedes mandar hasta ${MAX_ADJUNTOS} archivos por mensaje.`); break; }
    else validos.push(f);
  }
  return { validos, avisos };
}
