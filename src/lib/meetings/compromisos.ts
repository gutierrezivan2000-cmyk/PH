/**
 * Llevar un compromiso de una reunión a la Bitácora. Puro: lo usan la pantalla (para proponer la fecha y saber cuáles ya se llevaron) y
 * la ruta de la Bitácora (para no crear dos veces el mismo).
 */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const normal = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();
const iso = (a: number, m: number, d: number): string | null => {
  const f = new Date(Date.UTC(a, m - 1, d));
  if (f.getUTCMonth() !== m - 1 || f.getUTCDate() !== d) return null; // 31 de noviembre
  return f.toISOString().slice(0, 10);
};

/**
 * La fecha (AAAA-MM-DD) que se dijo en la reunión, solo si es una fecha de verdad: «antes del 31 de octubre», «15/11/2026». Lo demás
 * («esta semana», «próxima reunión») devuelve null y la persona la escribe: inventarla crearía un vencimiento falso.
 * Sin año, es la primera vez que ese día cae desde la reunión (`desde`, AAAA-MM-DD).
 */
export function fechaDeCompromiso(texto: string | null | undefined, desde: string): string | null {
  const t = normal(texto ?? "");
  if (!t) return null;
  const completa = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(t);
  if (completa) return iso(+completa[1], +completa[2], +completa[3]);
  const barras = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(t);
  if (barras) return iso(+barras[3], +barras[2], +barras[1]);
  const palabras = new RegExp(`\\b(\\d{1,2})(?:º|°)? de (${MESES.join("|")})(?:\\s+(?:de|del)\\s+(\\d{4}))?`).exec(t);
  if (!palabras) return null;
  const dia = +palabras[1];
  const mes = MESES.indexOf(palabras[2]) + 1;
  if (palabras[3]) return iso(+palabras[3], mes, dia);
  const anio = +desde.slice(0, 4);
  const este = iso(anio, mes, dia);
  return este && este >= desde ? este : iso(anio + 1, mes, dia);
}

/** FNV-1a de 32 bits: basta para distinguir los compromisos de UNA reunión y es igual en el navegador y en el servidor. */
function huella(texto: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0");
}

/** La clave del recordatorio. Sale del texto y no de «C3»: si se rehace el resumen, los números pueden cambiar de compromiso. */
export const claveDeCompromiso = (meetingId: string, texto: string): string => `custom-reunion-${meetingId}-${huella(normal(texto))}`;
