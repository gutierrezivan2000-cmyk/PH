/**
 * Responder una PQRS o cambiar su estado: el ÚNICO sitio que lo hace. Lo usan la bandeja (/api/pqrs) y los agentes cuando la persona
 * aprueba su propuesta, para que las reglas sean las mismas por los dos caminos: una cerrada no se responde sin reabrirla, la misma
 * respuesta no sale dos veces y el residente se entera por correo si dejó uno.
 *
 * No anota eventos: quien llama sabe quién fue (la administración o un agente).
 */
import { correoEnTexto } from "@/lib/correos";
import type { ESTADOS_DE_PQRS } from "@/lib/pqrs";
import { tomarTurno } from "@/lib/una-sola-vez";

export type EstadoDePqrs = (typeof ESTADOS_DE_PQRS)[number];

export type CambioDePqrs = {
  userId: string;
  /** Por su id (la bandeja) o por su código dentro de una copropiedad (los agentes). */
  cual: { id: string } | { code: string; propertyId: string };
  /** "" = solo cambiar el estado. */
  respuesta: string;
  estado?: EstadoDePqrs | null;
  /** Mandarle la respuesta por correo, si dejó una dirección. */
  avisar: boolean;
};

type Solicitud = { id: string; code: string; propertyId: string; subject: string };
export type ResultadoDePqrs =
  | { tipo: "no_encontrada" }
  | { tipo: "cerrada" }
  | { tipo: "no_disponible" }
  /** La misma respuesta se guardó hace un momento (doble clic o reintento): no se repite. */
  | { tipo: "repetida"; solicitud: Solicitud }
  | { tipo: "hecho"; solicitud: Solicitud; estado: string; notificado: boolean; motivoSinAviso?: string; cuotaAgotada?: boolean };

export const MENSAJE_DE_CERRADA = "Esta solicitud está cerrada. Reábrela para responder.";
const VENTANA_SIN_REPETIR_MS = 2 * 60 * 1000;

export async function cambiarPqrs({ userId, cual, respuesta, estado, avisar }: CambioDePqrs): Promise<ResultadoDePqrs> {
  const { db } = await import("@/lib/db");
  const pqrs = await db.pqrs.findFirst({
    where: { ...cual, userId },
    select: { id: true, code: true, status: true, propertyId: true, residentContact: true, subject: true, property: { select: { name: true } } },
  });
  if (!pqrs) return { tipo: "no_encontrada" };
  if (respuesta && !estado && pqrs.status === "cerrado") return { tipo: "cerrada" };
  const solicitud: Solicitud = { id: pqrs.id, code: pqrs.code, propertyId: pqrs.propertyId, subject: pqrs.subject };

  // Doble clic o reintento: la misma respuesta no se guarda (ni se manda por correo) dos veces.
  const turno = respuesta ? await tomarTurno("pqrs-respuesta", [pqrs.id, respuesta], VENTANA_SIN_REPETIR_MS) : null;
  if (turno && !turno.ok) return turno.noDisponible ? { tipo: "no_disponible" } : { tipo: "repetida", solicitud };

  // Responder pasa de «radicado» a «en proceso»; en cualquier otro estado la respuesta no lo devuelve hacia atrás.
  const nuevo = estado || (respuesta && pqrs.status === "radicado" ? "en_proceso" : undefined);
  try {
    // La respuesta y el estado van juntos: a medias, el administrador reintentaba y el residente la veía dos veces.
    await db.$transaction([
      ...(respuesta ? [db.pqrsMessage.create({ data: { pqrsId: pqrs.id, fromAdmin: true, content: respuesta } })] : []),
      db.pqrs.update({ where: { id: pqrs.id }, data: nuevo ? { status: nuevo } : { updatedAt: new Date() } }),
    ]);
  } catch (e) {
    if (turno?.ok) await turno.soltar();
    throw e;
  }

  const hecho = { tipo: "hecho" as const, solicitud, estado: nuevo ?? pqrs.status, notificado: false };
  if (!avisar || !respuesta) return hecho;
  // El campo de contacto es libre: puede traer también el teléfono.
  const destino = correoEnTexto(pqrs.residentContact);
  if (!destino) return { ...hecho, motivoSinAviso: "El residente no dejó un correo válido: verá la respuesta en su portal." };
  return { ...hecho, ...(await avisarAlResidente(userId, destino, pqrs, respuesta)) };
}

/** La respuesta ya quedó guardada: si el correo falla se dice, pero no se lanza (repetir la petición la duplicaría). */
async function avisarAlResidente(
  userId: string,
  destino: string,
  pqrs: { code: string; subject: string; property: { name: string } },
  respuesta: string,
): Promise<{ notificado: boolean; motivoSinAviso?: string; cuotaAgotada?: boolean }> {
  const noSalio = { notificado: false, motivoSinAviso: "No se pudo enviar el correo: el residente la verá en su portal." };
  try {
    const { db } = await import("@/lib/db");
    const { sendAnnouncementEmails, textToEmailHtml } = await import("@/lib/email");
    const { getEmailQuota, reservarEmails, liberarEmails } = await import("@/lib/email-quota");
    const { checkSubscriptionAccess } = await import("@/lib/usage");

    // Cuenta contra el cupo mensual como cualquier otro correo, con la misma reserva atómica.
    const acceso = await checkSubscriptionAccess(userId);
    const reserva = await reservarEmails(userId, 1, await getEmailQuota(userId, acceso.status === "beta"));
    if (!reserva.allowed) return { notificado: false, cuotaAgotada: !reserva.unavailable, motivoSinAviso: reserva.reason };

    let enviados = 0;
    try {
      const admin = await db.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, company: true, logoUrl: true, brandColor: true },
      });
      const r = await sendAnnouncementEmails({
        recipients: [destino],
        subject: `Respuesta a su solicitud ${pqrs.code} — ${pqrs.subject}`.replace(/\s+/g, " ").slice(0, 150),
        contentHtml: textToEmailHtml(respuesta),
        propertyName: pqrs.property.name,
        senderName: admin?.company || admin?.name || "Administración",
        replyTo: admin?.email || undefined,
        logoUrl: admin?.logoUrl,
        brandColor: admin?.brandColor,
        pie: `Lo recibes porque dejaste este correo en la solicitud ${pqrs.code}. También puedes ver la respuesta en el portal de tu unidad.`,
      });
      enviados = r.sent;
    } finally {
      if (enviados === 0) await liberarEmails(userId, 1);
    }
    return enviados > 0 ? { notificado: true } : noSalio;
  } catch (e) {
    console.error("[pqrs-respuesta] no se pudo avisar al residente:", e instanceof Error ? e.message : e);
    return noSalio;
  }
}
