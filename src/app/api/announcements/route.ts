export const runtime = "nodejs";
export const maxDuration = 300; // hasta 1.000 unidades = 10 lotes de correo, con pausas y reintentos

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { exigirModulo } from "@/lib/modulos-acceso";
import { registrarEvento } from "@/lib/agentes/eventos";
import { separarCorreos } from "@/lib/correos";
import { rateLimit } from "@/lib/rate-limit";
import { tomarTurno } from "@/lib/una-sola-vez";

const IS_DEMO = process.env.DEMO_MODE === "true";

/** El mismo comunicado (copropiedad, asunto y texto) no se manda dos veces dentro de esta ventana. */
const VENTANA_SIN_REPETIR_MS = 10 * 60 * 1000;

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  {
    const puerta = await exigirModulo("comunicados");
    if ("error" in puerta) return puerta.error;
  }
  if (IS_DEMO) {
    const { getDemoAnnouncements } = await import("@/lib/demo-store");
    const announcements = getDemoAnnouncements(req.nextUrl.searchParams.get("propertyId"));
    const used = announcements.reduce((s, a) => s + a.recipientCount, 0);
    return NextResponse.json({ announcements, quota: { used, limit: 500 } });
  }

  try {
    const { db } = await import("@/lib/db");
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { getEmailQuota, getEmailsSentThisMonth } = await import("@/lib/email-quota");
    const { checkSubscriptionAccess } = await import("@/lib/usage");

    const propertyId = req.nextUrl.searchParams.get("propertyId");
    const where: { userId: string; propertyId?: string } = { userId: session.user.id };
    if (propertyId) where.propertyId = propertyId;

    const [announcements, access] = await Promise.all([
      db.announcement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        take: 50,
        include: { property: { select: { name: true } } },
      }),
      checkSubscriptionAccess(session.user.id),
    ]);
    const isBeta = access.status === "beta";
    const [limit, used] = await Promise.all([
      getEmailQuota(session.user.id, isBeta),
      getEmailsSentThisMonth(session.user.id),
    ]);

    return NextResponse.json({ announcements, quota: { used: Math.min(used, limit), limit } });
  } catch (error) {
    console.error("[announcements GET]", error);
    return NextResponse.json({ error: "Error al cargar comunicados" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  {
    const puerta = await exigirModulo("comunicados", { escribe: true });
    if ("error" in puerta) return puerta.error;
  }

  const body = await req.json().catch(() => ({}));
  const { propertyId, subject, content } = body as {
    propertyId?: string;
    subject?: string;
    content?: string;
  };

  if (!propertyId || !subject?.trim() || !content?.trim()) {
    return NextResponse.json(
      { error: "Propiedad, asunto y contenido son requeridos." },
      { status: 400 }
    );
  }
  if (subject.length > 150 || content.length > 10000) {
    return NextResponse.json({ error: "Asunto o contenido demasiado largo." }, { status: 400 });
  }

  if (IS_DEMO) {
    // Nothing is actually mailed, but reporting 0 after the button offered to
    // send to 11 residents reads as a failure. Echo the real recipient count.
    const { getDemoUnits } = await import("@/lib/demo-store");
    const sent = getDemoUnits(propertyId).filter((u) => u.email).length;
    return NextResponse.json({ ok: true, sent, demo: true });
  }

  try {
    const { db } = await import("@/lib/db");
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { checkSubscriptionAccess } = await import("@/lib/usage");
    const { getEmailQuota, reservarEmails, liberarEmails } = await import("@/lib/email-quota");
    const { sendAnnouncementEmails, textToEmailHtml } = await import("@/lib/email");

    // Active plan / trial / beta required to send.
    const access = await checkSubscriptionAccess(session.user.id);
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.reason || "Necesitas una suscripción activa para enviar comunicados." },
        { status: 403 }
      );
    }
    const isBeta = access.status === "beta";

    const property = await db.property.findFirst({
      where: { id: propertyId, userId: session.user.id },
      select: { id: true, name: true },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const units = await db.unit.findMany({
      where: { propertyId },
      select: { email: true },
    });
    // Las direcciones mal escritas se apartan y se informan: una sola hacía que el proveedor rechazara el lote entero.
    const { enviables: recipients, malEscritos } = separarCorreos(units.map((u) => u.email));
    const sinCorreo = units.filter((u) => !u.email?.trim()).length;
    if (recipients.length === 0) {
      return NextResponse.json(
        {
          error: malEscritos.length
            ? "Los correos registrados en esta propiedad están mal escritos. Corrígelos en Destinatarios antes de enviar."
            : "Esta propiedad no tiene destinatarios con correo. Agrega unidades primero.",
        },
        { status: 400 }
      );
    }

    // Freno de ráfagas por usuario (atómico, y deniega si la base falla).
    const ritmo = await rateLimit(`announce:${session.user.id}`, {
      max: 3,
      windowMs: 60_000,
      failClosed: true,
    });
    if (!ritmo.allowed) {
      return NextResponse.json(
        {
          error: ritmo.unavailable
            ? "Servicio temporalmente no disponible. Intenta de nuevo en unos segundos."
            : "Demasiados envíos seguidos. Espera un momento antes de enviar otro comunicado.",
        },
        {
          status: ritmo.unavailable ? 503 : 429,
          headers: { "Retry-After": String(ritmo.retryAfterSec ?? 30) },
        }
      );
    }

    const asunto = subject.trim().replace(/\s+/g, " ");
    const texto = content.trim();

    // Doble clic, dos pestañas o reintento tras una red lenta: el mismo comunicado sale una sola vez.
    const turno = await tomarTurno("comunicado", [session.user.id, propertyId, asunto, texto], VENTANA_SIN_REPETIR_MS);
    if (!turno.ok) {
      return turno.noDisponible
        ? NextResponse.json({ error: "Servicio temporalmente no disponible. Intenta de nuevo en unos segundos." }, { status: 503, headers: { "Retry-After": "30" } })
        : NextResponse.json(
            { error: "Este mismo comunicado se envió (o se está enviando) hace menos de 10 minutos. Revisa «Enviados» antes de repetirlo.", code: "ya_enviado" },
            { status: 409 }
          );
    }

    // Reserva atómica ANTES de enviar: dos envíos simultáneos no pueden pasarse de la cuota.
    const limiteMensual = await getEmailQuota(session.user.id, isBeta);
    const reserva = await reservarEmails(session.user.id, recipients.length, limiteMensual);
    if (!reserva.allowed) {
      await turno.soltar();
      if (reserva.unavailable) {
        return NextResponse.json({ error: reserva.reason }, { status: 503, headers: { "Retry-After": "30" } });
      }
      return NextResponse.json({ error: reserva.reason, code: "email_quota" }, { status: 403 });
    }

    // El registro se crea ANTES de enviar. Al revés, si la base fallaba al final, los correos ya habían salido pero la pantalla decía
    // «error», el comunicado no quedaba en ninguna parte y el administrador lo volvía a mandar a todo el edificio.
    let resultado: { sent: number; failed: number; fallidos?: string[] };
    let announcement: { id: string; subject: string } | null = null;
    try {
      const admin = await db.user.findUnique({
        where: { id: session.user.id },
        select: { name: true, email: true, company: true, logoUrl: true, brandColor: true },
      });
      announcement = await db.announcement.create({
        data: { userId: session.user.id, propertyId, subject: asunto, content: texto, status: "sending", recipientCount: 0 },
        select: { id: true, subject: true },
      });
      resultado = await sendAnnouncementEmails({
        recipients,
        subject: asunto,
        contentHtml: textToEmailHtml(texto),
        propertyName: property.name,
        senderName: admin?.company || admin?.name || "Administración",
        replyTo: admin?.email || undefined,
        logoUrl: admin?.logoUrl,
        brandColor: admin?.brandColor,
        clave: `comunicado-${announcement.id}`,
      });
    } catch (e) {
      // No salió nada: se devuelve la reserva, se borra el registro a medias y se deja reintentar.
      await liberarEmails(session.user.id, recipients.length);
      if (announcement) await db.announcement.deleteMany({ where: { id: announcement.id, userId: session.user.id } }).catch(() => {});
      await turno.soltar();
      throw e;
    }
    const { sent, failed } = resultado;

    // Se devuelve a la cuota lo reservado que no se pudo enviar.
    await liberarEmails(session.user.id, recipients.length - sent);

    if (sent === 0) {
      await db.announcement.deleteMany({ where: { id: announcement.id, userId: session.user.id } }).catch(() => {});
      await turno.soltar();
      return NextResponse.json(
        { error: "No se pudo enviar el comunicado: no salió ningún correo. Intenta de nuevo en unos minutos; si sigue igual, escribe a soporte." },
        { status: 502 }
      );
    }

    // Ya salió: si falla esta actualización se dice que se envió (repetirlo duplicaría los correos); queda como «sin confirmar».
    try {
      await db.announcement.update({ where: { id: announcement.id }, data: { status: "sent", recipientCount: sent, sentAt: new Date() } });
    } catch (e) {
      console.error("[announcements POST] el comunicado salió pero no se pudo cerrar su registro:", announcement.id, e);
    }

    await registrarEvento({
      userId: session.user.id,
      propertyId,
      modulo: "comunicados",
      accion: "comunicado_enviado",
      resumen: `Comunicado «${announcement.subject.slice(0, 100)}» enviado a ${sent} destinatarios`,
      refType: "Announcement",
      refId: announcement.id,
    });

    return NextResponse.json(
      {
        ok: true,
        sent,
        failed,
        id: announcement.id,
        // Para que el administrador sepa a quién le falta: direcciones que no salieron, mal escritas y unidades sin correo.
        sinSalir: [...(resultado.fallidos ?? []), ...malEscritos].slice(0, 20),
        totalSinSalir: failed + malEscritos.length,
        sinCorreo,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[announcements POST]", error);
    return NextResponse.json({ error: "Error al enviar el comunicado" }, { status: 500 });
  }
}
