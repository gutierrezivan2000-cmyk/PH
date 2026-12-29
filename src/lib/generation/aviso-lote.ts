/**
 * Qué le decimos a la persona cuando lanza un lote (POST /api/empresa/batch): cuántas entraron, cuántas no y por qué.
 *
 * Pura (sin base de datos ni React), como `reintento-lote`. Antes la pantalla ignoraba los conteos: elegías 40 copropiedades, quedaba cupo
 * para 10, y las otras 30 desaparecían del lote sin una palabra.
 */
import { esLimiteDePlan } from "@/lib/limite-de-plan";

export type AvisoDeLote = { tipo: "error" | "aviso"; titulo: string; texto?: string; verPlanes?: boolean };

const contador = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/** Las que se quedaron por fuera, una frase por motivo y con lo que se puede hacer. */
function motivos(d: Record<string, unknown>): string[] {
  const porTope = contador(d.skippedCap);
  const yaHechas = contador(d.skippedExisting);
  const sinDatos = contador(d.skippedNoData);
  const frases: string[] = [];
  if (porTope > 0) frases.push(`${porTope} no ${plural(porTope, "cabe", "caben")} en el tope de generaciones de este mes: ${plural(porTope, "lánzala", "lánzalas")} cuando se renueve, el primero del próximo mes.`);
  if (yaHechas > 0) frases.push(`${yaHechas} ya ${plural(yaHechas, "tiene ese documento o está", "tienen ese documento o están")} en proceso: para rehacerlo, marca «Regenerar ya generadas».`);
  if (sinDatos > 0) frases.push(`${sinDatos} no ${plural(sinDatos, "tiene", "tienen")} archivos cargados de ese mes.`);
  return frases;
}

/** El aviso, o null si entraron todas. `ok` y `estado` son los de la respuesta HTTP; `datos`, su JSON (o null si no se pudo leer). */
export function avisoDeLote(ok: boolean, estado: number, datos: unknown): AvisoDeLote | null {
  const d = datos && typeof datos === "object" && !Array.isArray(datos) ? (datos as Record<string, unknown>) : {};
  const frases = motivos(d);
  if (!ok) {
    const delServidor = typeof d.error === "string" ? d.error.trim() : "";
    return {
      tipo: "error",
      titulo: delServidor || "No se pudo iniciar el lote. Inténtalo de nuevo en un momento.",
      ...(frases.length ? { texto: frases.join(" ") } : {}),
      // Un 403 también puede ser un archivo ajeno: solo se ofrece cambiar de plan cuando eso lo arregla.
      ...(estado === 402 || esLimiteDePlan(d) ? { verPlanes: true } : {}),
    };
  }
  if (frases.length === 0) return null;
  const creadas = contador(d.created);
  return { tipo: "aviso", titulo: `El lote salió con ${creadas} ${plural(creadas, "copropiedad", "copropiedades")}. No todas entraron.`, texto: frases.join(" ") };
}
