/**
 * El recaudo de Cartera dentro del Presupuesto. Los pagos se anotan en Cartera y los ingresos ejecutados en Presupuesto: sin un puente,
 * quien llevaba la cartera al día veía «Ingresos ejecutados $0». El puente es deliberadamente pequeño: el recaudo de un mes entra como UN
 * movimiento de ingreso, que la persona revisa y registra una sola vez.
 *
 * La marca que lo identifica va en la nota del movimiento (también sale en el Excel del contador).
 */
export const MESES_LARGOS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** «2026-12». */
export function claveDeMes(anio: number, mes: number): string {
  return `${anio}-${String(mes).padStart(2, "0")}`;
}

/** Lee «2026-12»; null si no es un mes. */
export function leerClaveDeMes(clave: unknown): { anio: number; mes: number } | null {
  const m = typeof clave === "string" ? /^(20\d{2})-(0[1-9]|1[0-2])$/.exec(clave) : null;
  return m ? { anio: Number(m[1]), mes: Number(m[2]) } : null;
}

export function notaDeRecaudo(clave: string): string {
  return `Recaudo de Cartera ${clave}`;
}

export type RecaudoDelMes = {
  /** 1 a 12. */
  mes: number;
  /** Lo que entró en Cartera ese mes, en pesos. */
  total: number;
  pagos: number;
  /** Lo que ya se registró como ingreso por ese recaudo; null si todavía no. */
  registrado: number | null;
};

// Colombia es UTC-5 todo el año.
const BOGOTA_MS = 5 * 60 * 60 * 1000;

/** El año en días de Bogotá: un pago del 31 de diciembre a las 8 p. m. es de ese año aunque en UTC ya sea el siguiente. */
export function limitesDelAnio(anio: number): { gte: Date; lt: Date } {
  return { gte: new Date(Date.UTC(anio, 0, 1) + BOGOTA_MS), lt: new Date(Date.UTC(anio + 1, 0, 1) + BOGOTA_MS) };
}

/** Los doce meses del año: cuánto entró en Cartera (por fecha de pago, en Bogotá) y si ya está en el presupuesto. */
export function recaudoPorMes(
  anio: number,
  pagos: readonly { amount: number; receivedAt: Date }[],
  movimientos: readonly { note: string | null; amount: number }[],
): RecaudoDelMes[] {
  const meses: RecaudoDelMes[] = Array.from({ length: 12 }, (_, i) => {
    const nota = notaDeRecaudo(claveDeMes(anio, i + 1));
    return { mes: i + 1, total: 0, pagos: 0, registrado: movimientos.find((m) => m.note === nota)?.amount ?? null };
  });
  for (const p of pagos) {
    const local = new Date(p.receivedAt.getTime() - BOGOTA_MS);
    if (local.getUTCFullYear() !== anio) continue;
    const m = meses[local.getUTCMonth()];
    m.total += p.amount;
    m.pagos++;
  }
  return meses;
}
