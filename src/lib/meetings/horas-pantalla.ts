/**
 * Las horas de reuniones tal como se escriben en Suscripción (puro: se prueba sin React). La tarjeta de uso dibuja lo que esto decide.
 */
import type { HorasDeReunionesDTO } from "./dto";
import { formatearDuracion } from "./tipos";

const HORA_MS = 3_600_000;

/** «3 h 30 min», y «0 h» cuando no se ha usado nada (`formatearDuracion` dice «—» para cero). */
const horas = (ms: number): string => (ms > 0 ? formatearDuracion(ms) : "0 h");

export type HorasEnPantalla =
  | {
      /** Sin tope: solo se dice cuántas horas lleva. */
      ilimitado: true;
      etiqueta: string;
      cifra: string;
      nota: string;
    }
  | {
      ilimitado: false;
      /** El rótulo de la fila del medidor. */
      etiqueta: string;
      /** «3 h 30 min de 10 h». */
      cifra: string;
      /** Lo que queda, en una frase («Horas: quedan 6 h 30 min este mes.»), o que se acabaron. */
      resumen: string;
      /** Ya no queda nada. */
      agotado: boolean;
      /** Lo usado y el tope, en horas, para llenar las celdas del medidor. */
      usadoHoras: number;
      totalHoras: number;
    };

export function horasEnPantalla(h: HorasDeReunionesDTO): HorasEnPantalla {
  if (h.ilimitado || h.limiteMs === null) {
    return { ilimitado: true, etiqueta: "Horas de reuniones este mes", cifra: horas(h.usadoMs), nota: "Sin tope de horas durante la fase de prueba." };
  }
  const cuando = h.periodo === "mes" ? "este mes" : "en la prueba";
  const restanMs = h.restanMs ?? Math.max(0, h.limiteMs - h.usadoMs);
  const agotado = restanMs <= 0;
  return {
    ilimitado: false,
    etiqueta: h.periodo === "mes" ? "Horas este mes" : "Horas de la prueba",
    cifra: `${horas(h.usadoMs)} de ${horas(h.limiteMs)}`,
    resumen: agotado ? `Ya usaste las ${horas(h.limiteMs)} de reuniones ${h.periodo === "mes" ? "de este mes" : "de la prueba"}.` : `Horas: quedan ${horas(restanMs)} ${cuando}.`,
    agotado,
    usadoHoras: h.usadoMs / HORA_MS,
    totalHoras: h.limiteMs / HORA_MS,
  };
}

/** Lo que se le dice a la persona ANTES de grabar o subir. */
export type AvisoDeHoras = { tipo: "info" | "poco" | "bloqueo"; texto: string };

const UNA_REUNION_MS = 2 * HORA_MS;
/** Estados en los que la reunión se guarda pero no se procesa. */
const SIN_PLAN = new Set(["trial_expired", "expired", "canceled", "past_due", "inactive", "none"]);

/**
 * Cuántas horas quedan, para decirlo antes de subir tres horas de audio: el cupo solo se comprobaba al final, cuando la reunión ya no se
 * podía procesar. Null si no hay tope o no se sabe. `bloqueo`: se puede grabar igual (el audio se guarda), pero no se va a transcribir.
 */
export function avisoDeHoras(uso: { planStatus?: string; reuniones?: HorasDeReunionesDTO | null } | null | undefined): AvisoDeHoras | null {
  if (!uso) return null;
  if (SIN_PLAN.has(uso.planStatus ?? "")) {
    return { tipo: "bloqueo", texto: "Tu plan no está vigente. Puedes grabar o subir la reunión y la guardamos, pero solo la transcribimos cuando tengas un plan." };
  }
  const h = uso.reuniones;
  if (!h || h.ilimitado || h.limiteMs === null) return null;
  const restan = h.restanMs ?? Math.max(0, h.limiteMs - h.usadoMs);
  const periodo = h.periodo === "mes" ? "este mes" : "en tu prueba gratis";
  if (restan <= 0) {
    return { tipo: "bloqueo", texto: `Ya usaste las ${horas(h.limiteMs)} de reuniones ${h.periodo === "mes" ? "de este mes" : "de tu prueba gratis"}. Puedes grabar o subir esta y la guardamos, pero se transcribe cuando tengas horas.` };
  }
  return { tipo: restan < UNA_REUNION_MS ? "poco" : "info", texto: `Te quedan ${horas(restan)} de reuniones ${periodo}.${restan < UNA_REUNION_MS ? " Una reunión más larga queda guardada hasta que tengas horas." : ""}` };
}
