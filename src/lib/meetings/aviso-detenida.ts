/**
 * Avisa por correo que una reunión se detuvo: sin horas del plan (`sin_cupo`) o con un error. Lo llaman las dos transiciones, una vez cada
 * una. La pantalla dice «puedes cerrar esta página: te avisamos por correo», y antes solo se avisaba si todo salía bien: con el audio de
 * una asamblea esperando horas, la persona no se enteraba mientras corría el plazo del acta.
 *
 * Nunca lanza: un correo que no sale no puede tumbar la cola.
 */
import { db } from "@/lib/db";
import { urlBase } from "@/lib/app-url";
import { sendMeetingStoppedEmail } from "@/lib/email";

export async function avisarReunionDetenida(
  meetingId: string,
  aviso: { causa: "sin_cupo" | "error"; motivo: string | null; clave: string; sinSalida?: boolean },
  enviar: typeof sendMeetingStoppedEmail = sendMeetingStoppedEmail,
): Promise<void> {
  try {
    const reunion = await db.meeting.findFirst({ where: { id: meetingId }, select: { userId: true, title: true, property: { select: { name: true } } } });
    if (!reunion) return;
    const usuario = await db.user.findFirst({ where: { id: reunion.userId }, select: { email: true } });
    if (!usuario?.email) return;
    await enviar({
      to: usuario.email,
      title: reunion.title,
      propertyName: reunion.property?.name ?? "",
      causa: aviso.causa,
      motivo: aviso.motivo ?? "",
      sinSalida: aviso.sinSalida,
      url: `${urlBase()}/dashboard/reuniones/${meetingId}`,
      clave: `reunion-detenida/${meetingId}/${aviso.causa}/${aviso.clave}`,
    });
  } catch (e) {
    console.error("[meetings/aviso-detenida]", meetingId, e instanceof Error ? e.message : e);
  }
}
