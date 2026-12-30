/**
 * Corregir el acta de una reunión. El acta tiene dos caras: la que se lee en Reuniones (con sus minutos enlazados al audio) y la que se
 * exporta. La corrección solo cambiaba la segunda, y en Reuniones se seguía leyendo el texto viejo con la lista vieja de pendientes.
 * Ahora se corrige la que lleva los marcadores y de ella sale la otra. Puro: se prueba sin base de datos.
 */
import { PENDIENTE, desescaparHtml, escaparHtml, quitarMarcadores } from "./acta-texto";

/** Lo que se le entrega a la IA: el acta con sus marcadores y con sus signos normales (`&`, `<`), como la leería una persona. */
export const textoParaCorregir = (conMarcadores: string): string => desescaparHtml(conMarcadores);

/** Se agrega a la instrucción cuando el documento trae marcadores. */
export const REGLA_DE_MARCADORES =
  "El documento trae marcadores entre dobles corchetes, como [[D1]], [[C2]] o [[t=00:41:05]]: enlazan cada parte con el audio. Déjalos exactamente donde están y no inventes otros.";

const celdas = (fila: string): string[] => fila.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

/** Las tablas de la vista de Reuniones llevan una columna «Minuto» que, sin marcadores, quedaría vacía en el documento. */
function sinColumnaDeMinuto(texto: string): string {
  let columna = -1;
  let enTabla = false;
  return texto
    .split("\n")
    .map((linea) => {
      if (!linea.trim().startsWith("|")) {
        enTabla = false;
        columna = -1;
        return linea;
      }
      const c = celdas(linea);
      if (!enTabla) {
        enTabla = true;
        columna = c.findIndex((x) => /^minuto$/i.test(x));
      }
      if (columna < 0) return linea;
      return `| ${c.filter((_, i) => i !== columna).join(" | ")} |`;
    })
    .join("\n");
}

/** Lo que devolvió la IA, en las dos caras: con marcadores para Reuniones y limpia para el documento. */
export function carasDelActa(corregida: string): { conMarcadores: string; limpia: string } {
  return { conMarcadores: escaparHtml(corregida), limpia: sinColumnaDeMinuto(quitarMarcadores(corregida)) };
}

/** Los avisos que dependen de lo que falta en el texto; los demás (una decisión sin desarrollar…) los revisa la persona. */
const DEPENDE_DEL_TEXTO = /por completar\.$|^No se pudo identificar a los asistentes/;

/** Los pendientes de verificación después de corregir: se vuelve a contar lo que sigue sin completar en el texto. */
export function pendientesTrasCorregir(previos: readonly string[], corregida: string): string[] {
  const huecos = corregida.split(PENDIENTE).length - 1;
  const otros = previos.filter((p) => !DEPENDE_DEL_TEXTO.test(p.trim()));
  return huecos > 0 ? [`El acta todavía tiene ${huecos === 1 ? "un dato" : `${huecos} datos`} por completar.`, ...otros] : otros;
}

/** Lo mismo, sobre el JSON guardado en `outputFiles.actaPendientes`. */
export function pendientesGuardadosTrasCorregir(crudo: unknown, corregida: string): string {
  let previos: string[] = [];
  try {
    const lista: unknown = typeof crudo === "string" ? JSON.parse(crudo) : null;
    if (Array.isArray(lista)) previos = lista.filter((p): p is string => typeof p === "string");
  } catch {
    /* un valor dañado no impide guardar la corrección */
  }
  return JSON.stringify(pendientesTrasCorregir(previos, corregida));
}
