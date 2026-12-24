/**
 * Días hábiles y festivos de Colombia. Funciones puras (sin base de datos ni reloj propio) que usan PQRS, Asambleas y la Bitácora.
 *
 * Todo se calcula con fechas de calendario «AAAA-MM-DD» y no con `Date`: así el resultado no cambia con la zona horaria del
 * servidor. En producción el servidor corre en UTC, y a las 7 p. m. de Bogotá allá ya es el día siguiente: contar con la fecha
 * local corría un día los términos de casi todas las asambleas (que se hacen de noche).
 *
 * Día hábil = lunes a viernes que no sea festivo. Es una REFERENCIA: un reglamento o una entidad puede contar distinto.
 */

const FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_DIA = 86_400_000;

function aUtc(fecha: string): number {
  const m = FECHA.exec(fecha);
  if (!m) throw new Error(`Fecha inválida: ${fecha}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

const deUtc = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** La fecha de calendario en Bogotá (AAAA-MM-DD) de un instante. Colombia es UTC-5 todo el año. */
export function fechaEnBogota(instante: Date): string {
  return new Date(instante.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

/** Suma (o resta) días calendario. */
export function sumarDias(fecha: string, dias: number): string {
  return deUtc(aUtc(fecha) + dias * MS_DIA);
}

/** Días calendario de `desde` a `hasta` (negativo si ya pasó). */
export function diasEntre(desde: string, hasta: string): number {
  return Math.round((aUtc(hasta) - aUtc(desde)) / MS_DIA);
}

/** Suma meses de calendario. Si el mes de llegada es más corto, cae en su último día (31 de diciembre + 2 meses = 28 de febrero). */
export function sumarMeses(fecha: string, meses: number): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const ultimo = new Date(Date.UTC(a, m - 1 + meses + 1, 0)).getUTCDate();
  return deUtc(Date.UTC(a, m - 1 + meses, Math.min(d, ultimo)));
}

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher, calendario gregoriano). */
export function domingoDePascua(anio: number): string {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return deUtc(Date.UTC(anio, mes - 1, dia));
}

/** El lunes siguiente (o el mismo día si ya es lunes): el traslado de la Ley 51 de 1983, «Ley Emiliani». */
function alLunes(fecha: string): string {
  const ms = aUtc(fecha);
  return deUtc(ms + ((8 - new Date(ms).getUTCDay()) % 7) * MS_DIA);
}

export type Festivo = { fecha: string; nombre: string };

const cache = new Map<number, Festivo[]>();

/** Los festivos de un año, en orden. */
export function festivosDeColombia(anio: number): Festivo[] {
  const guardados = cache.get(anio);
  if (guardados) return guardados;
  const pascua = domingoDePascua(anio);
  const f = (mes: number, dia: number) => deUtc(Date.UTC(anio, mes - 1, dia));
  const lista: Festivo[] = [
    // Fecha fija
    { fecha: f(1, 1), nombre: "Año Nuevo" },
    { fecha: f(5, 1), nombre: "Día del Trabajo" },
    { fecha: f(7, 20), nombre: "Independencia de Colombia" },
    { fecha: f(8, 7), nombre: "Batalla de Boyacá" },
    { fecha: f(12, 8), nombre: "Inmaculada Concepción" },
    { fecha: f(12, 25), nombre: "Navidad" },
    // Se trasladan al lunes siguiente
    { fecha: alLunes(f(1, 6)), nombre: "Reyes Magos" },
    { fecha: alLunes(f(3, 19)), nombre: "San José" },
    { fecha: alLunes(f(6, 29)), nombre: "San Pedro y San Pablo" },
    { fecha: alLunes(f(8, 15)), nombre: "Asunción de la Virgen" },
    { fecha: alLunes(f(10, 12)), nombre: "Día de la Raza" },
    { fecha: alLunes(f(11, 1)), nombre: "Todos los Santos" },
    { fecha: alLunes(f(11, 11)), nombre: "Independencia de Cartagena" },
    // Dependen de la Pascua
    { fecha: sumarDias(pascua, -3), nombre: "Jueves Santo" },
    { fecha: sumarDias(pascua, -2), nombre: "Viernes Santo" },
    { fecha: sumarDias(pascua, 43), nombre: "Ascensión del Señor" },
    { fecha: sumarDias(pascua, 64), nombre: "Corpus Christi" },
    { fecha: sumarDias(pascua, 71), nombre: "Sagrado Corazón" },
  ];
  // Ley 2578 de 2026 (1 de junio): 9 de julio, con el traslado de la Ley 51 de 1983. Está demandada ante la Corte Constitucional;
  // si la declara inexequible, quitar esta línea (o ponerle un año final).
  if (anio >= 2026) lista.push({ fecha: alLunes(f(7, 9)), nombre: "Virgen de Chiquinquirá" });
  lista.sort((x, y) => x.fecha.localeCompare(y.fecha));
  cache.set(anio, lista);
  return lista;
}

export function esFestivo(fecha: string): boolean {
  return festivosDeColombia(Number(fecha.slice(0, 4))).some((x) => x.fecha === fecha);
}

/** Lunes a viernes que no sea festivo. */
export function esDiaHabil(fecha: string): boolean {
  const dia = new Date(aUtc(fecha)).getUTCDay();
  return dia !== 0 && dia !== 6 && !esFestivo(fecha);
}

/** El día en que se cumplen `dias` días hábiles contados desde el día SIGUIENTE a `desde` (que no cuenta, aunque sea hábil). */
export function sumarDiasHabiles(desde: string, dias: number): string {
  let fecha = desde;
  for (let faltan = dias; faltan > 0; ) {
    fecha = sumarDias(fecha, 1);
    if (esDiaHabil(fecha)) faltan--;
  }
  return fecha;
}

/** Días hábiles que hay después de `desde` y hasta `hasta` inclusive. Negativo si `hasta` ya pasó; 0 si es el mismo día. */
export function diasHabilesEntre(desde: string, hasta: string): number {
  if (desde === hasta) return 0;
  const [ini, fin, signo] = desde < hasta ? [desde, hasta, 1] : [hasta, desde, -1];
  let n = 0;
  for (let f = sumarDias(ini, 1); f <= fin; f = sumarDias(f, 1)) if (esDiaHabil(f)) n++;
  return n * signo || 0;
}
