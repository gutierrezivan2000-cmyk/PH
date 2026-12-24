import { urlBase } from "@/lib/app-url";

/**
 * Reglas de los certificados (puras, con pruebas). El paz y salvo afirma algo sobre dinero: no se emite si la cartera dice que la
 * unidad debe, y siempre queda registrado con qué se verificó y cuándo.
 */
export const TIPOS_DE_CERTIFICADO = ["paz_y_salvo", "residencia"] as const;
export type TipoDeCertificado = (typeof TIPOS_DE_CERTIFICADO)[number];

/** Días de vigencia cuando quien emite no indica una fecha. */
export const VIGENCIA_POR_DEFECTO_DIAS: Record<TipoDeCertificado, number> = { paz_y_salvo: 30, residencia: 90 };

/** Fecha de hoy en Bogotá (AAAA-MM-DD). */
export function hoyEnBogota(ahora: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(ahora);
}

/** AAAA-MM-DD de hoy (Bogotá) más N días. */
export function vigenciaPorDefecto(tipo: TipoDeCertificado, ahora: Date = new Date()): string {
  const [a, m, d] = hoyEnBogota(ahora).split("-").map(Number);
  const f = new Date(Date.UTC(a, m - 1, d + VIGENCIA_POR_DEFECTO_DIAS[tipo]));
  return f.toISOString().slice(0, 10);
}

/** Vencido: su fecha de validez (último día, hora de Bogotá) ya pasó. Sin fecha válida no se considera vencido. */
export function estaVencido(validUntil: unknown, ahora: Date = new Date()): boolean {
  return typeof validUntil === "string" && /^\d{4}-\d{2}-\d{2}$/.test(validUntil) && validUntil < hoyEnBogota(ahora);
}

/** Vigencia máxima de un certificado: refleja un momento, así que no puede quedar «vigente» por años por un error al escribir la fecha. */
export const VIGENCIA_MAXIMA_DIAS = 366;

/** La fecha de validez que escribe quien emite: real, de hoy en adelante y de máximo un año. Vacía = la vigencia por defecto. */
export function validarVigencia(
  validUntil: unknown,
  tipo: TipoDeCertificado,
  ahora: Date = new Date(),
): { ok: true; validUntil: string } | { ok: false; error: string } {
  if (validUntil === undefined || validUntil === null || validUntil === "") return { ok: true, validUntil: vigenciaPorDefecto(tipo, ahora) };
  const m = typeof validUntil === "string" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(validUntil) : null;
  // Se rechazan tanto las que no existen (2026-13-05) como las que JavaScript «corre» en silencio (2026-02-31).
  const d = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null;
  if (!m || !d || d.toISOString().slice(0, 10) !== m[0]) return { ok: false, error: "Fecha de validez inválida." };
  const hoy = hoyEnBogota(ahora);
  if (m[0] < hoy) return { ok: false, error: "La fecha de validez ya pasó: el certificado saldría vencido." };
  if ((d.getTime() - Date.parse(`${hoy}T00:00:00Z`)) / 86_400_000 > VIGENCIA_MAXIMA_DIAS) {
    return { ok: false, error: "La vigencia no puede pasar de un año: el certificado refleja el estado de la unidad al expedirlo." };
  }
  return { ok: true, validUntil: m[0] };
}

/** Días hacia atrás en los que la unidad debe tener al menos un cobro para que su cartera sirva de prueba de que está al día. */
export const DIAS_DE_CARTERA_RECIENTE = 62;

/**
 * ¿La cartera de la unidad está en uso? Una unidad sin un solo cobro (la administración no lleva Cartera en la plataforma) o con el
 * último de hace meses da saldo $0 sin que eso signifique que está al día: no hay con qué verificar.
 */
export function carteraEnUso(cobros: { dueDate: Date | string }[], ahora: Date = new Date()): boolean {
  const desde = ahora.getTime() - DIAS_DE_CARTERA_RECIENTE * 86_400_000;
  return cobros.some((c) => new Date(c.dueDate).getTime() >= desde);
}

export type VerificacionDeSaldo =
  | { origen: "cartera"; enMora: number; saldo: number }
  | { origen: "declarado" };

export type DecisionDePazYSalvo =
  | { ok: true; verificacion: VerificacionDeSaldo }
  | { ok: false; codigo: "saldo_pendiente" | "falta_confirmacion"; mensaje: string; enMora?: number; saldo?: number };

const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

/**
 * ¿Se puede emitir el paz y salvo?
 * - Con la unidad del directorio (hay cartera): no, si tiene valores vencidos sin pagar.
 * - Sin unidad del directorio (texto libre) o con una cartera que no está en uso (`enUso: false`, ver `carteraEnUso`): no hay con qué
 *   verificar, así que quien emite debe declarar que la unidad está al día, y queda registrado como declaración y no como verificación.
 */
export function decidirPazYSalvo(entrada: {
  cartera: { enMora: number; saldo: number; enUso?: boolean } | null;
  confirmaAlDia: boolean;
}): DecisionDePazYSalvo {
  if (entrada.cartera) {
    const { enMora, saldo } = entrada.cartera;
    if (enMora > 0.5) {
      return {
        ok: false,
        codigo: "saldo_pendiente",
        mensaje: `La unidad tiene ${pesos(enMora)} vencidos sin pagar. No se puede expedir un paz y salvo hasta que esté al día.`,
        enMora,
        saldo,
      };
    }
    if (entrada.cartera.enUso !== false) return { ok: true, verificacion: { origen: "cartera", enMora: 0, saldo } };
    if (!entrada.confirmaAlDia) {
      return {
        ok: false,
        codigo: "falta_confirmacion",
        mensaje: "Esta unidad no tiene cobros recientes en Cartera, así que el sistema no puede verificar que esté al día. Confirma que lo verificaste para expedir el paz y salvo.",
      };
    }
  } else if (!entrada.confirmaAlDia) {
    return {
      ok: false,
      codigo: "falta_confirmacion",
      mensaje: "Esta unidad no está en el directorio, así que no se puede verificar su cartera. Confirma que verificaste que está al día para expedir el paz y salvo.",
    };
  }
  return { ok: true, verificacion: { origen: "declarado" } };
}

/** Una revocación es definitiva y necesita un motivo claro. Devuelve el motivo limpio o un error. */
export function validarMotivoDeRevocacion(motivo: unknown): { ok: true; motivo: string } | { ok: false; error: string } {
  const m = typeof motivo === "string" ? motivo.trim().replace(/\s+/g, " ") : "";
  if (m.length < 8) return { ok: false, error: "Escribe el motivo de la revocación (mínimo 8 caracteres). Es definitiva y queda registrada." };
  return { ok: true, motivo: m.slice(0, 300) };
}

/**
 * Dirección pública base: la configurada; solo si falta se toma de la petición (nunca para enlaces que se envían a terceros).
 *
 * Orden: 1) la dirección configurada (`env`, NEXT_PUBLIC_APP_URL); 2) la cabecera Host de la petición, que en una petición real
 * siempre existe; 3) solo si tampoco hay Host, la dirección pública de la aplicación (urlBase: dominio de producción de Vercel o,
 * únicamente en desarrollo, localhost). Antes el último recurso era «localhost» también en producción, y el QR impreso en un
 * certificado quedaba apuntando a una página muerta que ya no se puede corregir. En producción sin ninguna dirección, urlBase
 * lanza y el error SUBE a propósito: es mejor que falle la impresión a que salga un QR a localhost.
 *
 * `entorno` solo existe para las pruebas (por omisión, process.env).
 */
export function baseUrlPublica(
  env: string | undefined,
  cabeceras: { host?: string | null; proto?: string | null },
  entorno: Record<string, string | undefined> = process.env
): string {
  const e = (env || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^\s]+$/.test(e)) return e;
  const host = (cabeceras.host || "").trim();
  if (host) return `${cabeceras.proto === "http" ? "http" : "https"}://${host}`;
  return urlBase(entorno);
}
