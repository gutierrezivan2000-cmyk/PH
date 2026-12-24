/**
 * El texto de la convocatoria a asamblea (puro, con pruebas): lo comparten el correo y la hoja que se imprime, para que no se
 * contradigan. Cita la Ley 675 de 2001 solo en lo que dice, y deja a salvo lo que disponga el reglamento.
 *
 * SOPH.IA prepara y envía la convocatoria y vigila los términos. NO lleva asistencia, poderes, quórum ni votaciones.
 */
import { fechaDeSegundaConvocatoria } from "@/lib/compliance";
import { fechaEnBogota } from "@/lib/dias-habiles";

const ZONA = "America/Bogota";

export const ETIQUETA_DE_MODALIDAD: Record<string, string> = {
  presencial: "Presencial",
  virtual: "Virtual",
  mixta: "Mixta (presencial y virtual)",
};

/** «jueves, 18 de marzo de 2027», siempre en hora de Bogotá (el navegador o el servidor pueden estar en otra). */
export function fechaLarga(instante: Date): string {
  return instante.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: ZONA });
}

export function horaDeBogota(instante: Date): string {
  return instante.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: ZONA });
}

/** Una fecha AAAA-MM-DD en texto largo. */
export const fechaLargaDeIso = (fecha: string): string => fechaLarga(new Date(`${fecha}T12:00:00-05:00`));

/** El valor de un campo «fecha y hora» del formulario (AAAA-MM-DDTHH:MM) como instante, entendido SIEMPRE en hora de Colombia. */
export function instanteDeFormulario(valor: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(valor)) return null;
  const d = new Date(`${valor}:00-05:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Lo que la convocatoria debe advertir si no hay quórum (Art. 41 pide dejar constancia de esto en la convocatoria). */
export function textoDeSegundaConvocatoria(date: Date): string {
  const segunda = fechaLargaDeIso(fechaDeSegundaConvocatoria(fechaEnBogota(date)));
  return `Si no se logra el quórum, habrá una reunión de segunda convocatoria el tercer día hábil siguiente (${segunda}) a las 8:00 p. m., salvo que el reglamento disponga otra cosa, que sesionará y decidirá válidamente con un número plural de propietarios, cualquiera que sea el porcentaje de coeficientes representados (Art. 41, Ley 675 de 2001).`;
}

export type DatosDeConvocatoria = {
  type: string;
  date: Date | string;
  modality: string;
  location: string | null;
  agenda: string[];
};

/** Asunto y cuerpo del correo de convocatoria. */
export function correoDeConvocatoria(a: DatosDeConvocatoria): { asunto: string; contenido: string } {
  const cuando = new Date(a.date);
  const ordinaria = a.type === "ordinaria";
  const tipo = ordinaria ? "Ordinaria" : "Extraordinaria";
  const fecha = fechaLarga(cuando);
  const lineas = [
    "Estimados propietarios:",
    `Por medio de la presente, y en cumplimiento del artículo 39 de la Ley 675 de 2001 y del reglamento de propiedad horizontal, se convoca a la Asamblea General ${tipo} de Copropietarios.`,
    [
      `Fecha: ${fecha}`,
      `Hora: ${horaDeBogota(cuando)}`,
      `Modalidad: ${ETIQUETA_DE_MODALIDAD[a.modality] ?? a.modality}`,
      ...(a.location ? [`${a.modality === "virtual" ? "Enlace" : "Lugar"}: ${a.location}`] : []),
    ].join("\n"),
    ["ORDEN DEL DÍA", ...a.agenda.map((punto, i) => `${i + 1}. ${punto}`)].join("\n"),
    `Quórum: la asamblea sesionará con un número plural de propietarios que represente más de la mitad de los coeficientes de copropiedad (Art. 45, Ley 675 de 2001). ${textoDeSegundaConvocatoria(cuando)}`,
    "Quienes no puedan asistir podrán hacerse representar mediante poder escrito, en los términos del reglamento.",
    ...(ordinaria ? [] : ["Por tratarse de una asamblea extraordinaria, solo se podrá decidir sobre los temas incluidos en este orden del día (Art. 39, Ley 675 de 2001)."]),
    "Agradecemos su puntual asistencia.",
    "Cordialmente,\nLa Administración",
  ];
  return { asunto: `Convocatoria: Asamblea General ${tipo} — ${fecha}`.slice(0, 150), contenido: lineas.join("\n\n") };
}

export type EstadoDeAsamblea = "convocada" | "realizada" | "cancelada";
export const ACCIONES_DE_ASAMBLEA = ["mark_convoked", "acta_ready", "mark_done", "cancel", "restore"] as const;
export type AccionDeAsamblea = (typeof ACCIONES_DE_ASAMBLEA)[number];

/**
 * Qué cambia con cada acción, o por qué no se puede.
 * - La fecha del envío es la prueba de la antelación: se guarda la PRIMERA vez y un reenvío no la mueve.
 * - No hay acta ni «realizada» de una reunión que no ha llegado o que se canceló.
 * - Restaurar solo deshace una cancelación, y vuelve al estado que tenía.
 */
export function transicionDeAsamblea(
  a: { status: string; date: Date; convokedAt: Date | null; actaReadyAt: Date | null },
  accion: AccionDeAsamblea,
  ahora: Date = new Date(),
): { ok: true; cambios: Record<string, unknown> | null } | { ok: false; error: string } {
  const cancelada = a.status === "cancelada";
  const yaFue = fechaEnBogota(a.date) <= fechaEnBogota(ahora);
  if (accion === "restore") {
    if (!cancelada) return { ok: true, cambios: null };
    return { ok: true, cambios: { status: a.actaReadyAt ? "realizada" : "convocada" } };
  }
  if (accion === "cancel") {
    if (a.actaReadyAt) return { ok: false, error: "Esta asamblea ya se hizo y tiene acta publicada: no se puede cancelar." };
    return { ok: true, cambios: cancelada ? null : { status: "cancelada" } };
  }
  if (cancelada) return { ok: false, error: "La asamblea está cancelada. Restáurala primero." };
  if (accion === "mark_convoked") return { ok: true, cambios: a.convokedAt ? null : { convokedAt: ahora } };
  if (!yaFue) return { ok: false, error: "La asamblea todavía no se ha hecho: no puede tener acta." };
  if (accion === "acta_ready") return { ok: true, cambios: a.actaReadyAt ? null : { actaReadyAt: ahora, status: "realizada" } };
  return { ok: true, cambios: a.status === "realizada" ? null : { status: "realizada" } };
}
