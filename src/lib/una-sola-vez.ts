import { createHash } from "node:crypto";
import { rateLimit } from "@/lib/rate-limit";

/**
 * «Una sola vez»: candado atómico contra el doble clic, la pestaña repetida y el reintento de una red lenta en las acciones que no se
 * pueden deshacer (mandar un comunicado a todo el edificio, responder una PQRS).
 *
 * Usa el contador de RateLimit con máximo 1: dos peticiones idénticas y simultáneas se serializan sobre la misma fila y solo una pasa.
 * La clave es una huella (SHA-256) de lo que se manda: el texto no queda en la tabla. Si la acción NO se completó hay que llamar a
 * `soltar()` para que la persona pueda reintentar sin esperar.
 */
export type Turno = { ok: true; soltar: () => Promise<void> } | { ok: false; noDisponible: boolean };

export async function tomarTurno(proposito: string, partes: (string | null | undefined)[], ventanaMs: number): Promise<Turno> {
  const huella = createHash("sha256").update(JSON.stringify(partes)).digest("hex").slice(0, 40);
  const key = `${proposito}:${huella}`;
  // failClosed: si no se puede contar, tampoco se puede garantizar que no se mande dos veces.
  const r = await rateLimit(key, { max: 1, windowMs: ventanaMs, failClosed: true });
  if (!r.allowed) return { ok: false, noDisponible: r.unavailable === true };
  return {
    ok: true,
    soltar: async () => {
      try {
        const { db } = await import("@/lib/db");
        await db.rateLimit.deleteMany({ where: { key } });
      } catch (e) {
        console.error("[una-sola-vez] no se pudo soltar el turno:", e instanceof Error ? e.message : e);
      }
    },
  };
}
