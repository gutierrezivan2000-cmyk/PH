/**
 * Pedirle algo a la API y saber qué decir si no sale.
 *
 * Varias pantallas trataban una respuesta con error como una lista vacía: a un cliente con el plan vencido, PQRS le decía «Aún no hay
 * solicitudes de residentes» mientras a esas solicitudes se les vencía el plazo. Un fallo siempre se dice, con las palabras del servidor
 * y con lo que la persona puede hacer.
 */
import type { AccionAviso } from "@/components/kit";
import { VER_PLANES } from "@/lib/limite-de-plan";

export type Fallo = {
  texto: string;
  /** Qué lo arregla: volver a pedirlo, cambiar o renovar el plan, o ingresar otra vez. */
  salida: "reintentar" | "planes" | "ingresar";
};
export type Respuesta<T> = { ok: true; datos: T } | { ok: false; fallo: Fallo; datos: Record<string, unknown> };

const SIN_CONEXION: Fallo = { texto: "No pudimos conectarnos. Revisa tu internet e inténtalo de nuevo.", salida: "reintentar" };

/** Lo que se dice según el código. Se mira el código y no un campo de la respuesta: no todas las rutas lo mandan. */
export function falloDe(estado: number, cuerpo: unknown): Fallo {
  const error = cuerpo && typeof cuerpo === "object" ? (cuerpo as { error?: unknown }).error : undefined;
  const delServidor = typeof error === "string" ? error.trim() : "";
  if (estado === 401) return { texto: "Tu sesión terminó. Vuelve a ingresar para continuar.", salida: "ingresar" };
  if (estado === 402 || estado === 403) return { texto: delServidor || "Tu plan no incluye esta función.", salida: "planes" };
  return { texto: delServidor || "Algo falló de nuestro lado. Inténtalo de nuevo en un momento.", salida: "reintentar" };
}

export async function pedirDatos<T>(url: string, opciones?: RequestInit): Promise<Respuesta<T>> {
  let res: Response;
  try {
    res = await fetch(url, opciones);
  } catch {
    return { ok: false, fallo: SIN_CONEXION, datos: {} };
  }
  const cuerpo: unknown = await res.json().catch(() => null);
  if (res.ok && cuerpo !== null) return { ok: true, datos: cuerpo as T };
  // Un «200» que no se puede leer (una página de error de un intermediario) tampoco es una respuesta.
  return { ok: false, fallo: falloDe(res.ok ? 502 : res.status, cuerpo), datos: cuerpo && typeof cuerpo === "object" ? (cuerpo as Record<string, unknown>) : {} };
}

/** El botón que acompaña al mensaje cuando reintentar no lo arregla. */
export function accionDe(fallo: Fallo | null | undefined): AccionAviso | undefined {
  if (fallo?.salida === "planes") return { ...VER_PLANES };
  if (fallo?.salida === "ingresar") return { etiqueta: "Ingresar", href: "/login" };
  return undefined;
}
