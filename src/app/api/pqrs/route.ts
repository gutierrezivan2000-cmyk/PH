export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { registrarEvento } from "@/lib/agentes/eventos";
import { correoEnTexto } from "@/lib/correos";
import { ESTADOS_ABIERTOS, ESTADOS_DE_PQRS, plazoDePqrs } from "@/lib/pqrs";
import { tomarTurno } from "@/lib/una-sola-vez";

const IS_DEMO = process.env.DEMO_MODE === "true";
const STATUSES = ESTADOS_DE_PQRS;

/** Bandeja del administrador. Query: ?propertyId=&status=
 *  Leer pide lo mismo que responder: módulo abierto para la cuenta y plan que lo cubra (si el plan dejó de cubrirlo, el portal
 *  tampoco recibe solicitudes nuevas). Las abiertas van primero y de la más antigua a la más nueva —la que antes vence—, para que
 *  el tope de filas nunca esconda una sin responder. Cada una lleva su `plazo` de referencia. */
export async function GET(req: NextRequest) {
  if (IS_DEMO) {
    const { getDemoPqrs } = await import("@/lib/demo-store");
    const s = req.nextUrl.searchParams.get("status") || undefined;
    const demo = getDemoPqrs(req.nextUrl.searchParams.get("propertyId"), s);
    return NextResponse.json({ ...demo, pqrs: demo.pqrs.map((p) => ({ ...p, plazo: plazoDePqrs(p) })), canAct: true });
  }

  const { auth } = await import("@/lib/auth");
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  // La bandeja tiene la misma compuerta que escribir en ella: módulo abierto para la cuenta Y plan que lo cubra (salvo piloto).
  const { requireCartera, ownerHasCarteraPlan } = await import("@/lib/cartera-server");
  const acceso = await requireCartera("pqrs");
  if ("error" in acceso) return acceso.error;
  const userId = acceso.userId;
  const canAct = await ownerHasCarteraPlan(userId, "pqrs");

  const propertyId = req.nextUrl.searchParams.get("propertyId") || undefined;
  const status = req.nextUrl.searchParams.get("status") || undefined;

  try {
    const { db } = await import("@/lib/db");
    const base = { userId, ...(propertyId ? { propertyId } : {}) };
    const include = {
      messages: { orderBy: { createdAt: "asc" as const } },
      property: { select: { name: true } },
    };
    const pedido = status && STATUSES.includes(status as (typeof STATUSES)[number]) ? status : null;
    const abiertos = ESTADOS_ABIERTOS.filter((e) => !pedido || e === pedido);
    const cerrados = STATUSES.filter((e) => !(ESTADOS_ABIERTOS as readonly string[]).includes(e) && (!pedido || e === pedido));

    const [porResponder, terminadas, grouped] = await Promise.all([
      abiertos.length
        ? db.pqrs.findMany({ where: { ...base, status: { in: abiertos } }, orderBy: [{ createdAt: "asc" }], take: 200, include })
        : [],
      cerrados.length
        ? db.pqrs.findMany({ where: { ...base, status: { in: cerrados } }, orderBy: [{ createdAt: "desc" }], take: 100, include })
        : [],
      db.pqrs.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
    ]);
    const ahora = new Date();
    const pqrs = [...porResponder, ...terminadas].map((q) => ({ ...q, plazo: plazoDePqrs(q, ahora) }));

    const counts: Record<string, number> = {};
    for (const g of grouped) counts[g.status] = g._count._all;

    return NextResponse.json({ pqrs, counts, canAct });
  } catch (e) {
    console.error("[pqrs GET]", e);
    return NextResponse.json({ error: "Error al cargar las PQRS" }, { status: 500 });
  }
}

/** Respond to a PQRS and/or change its status. Body { id, reply?, status?, notify? }. */
export async function PATCH(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true });

  const r = await requireCartera("pqrs");
  if ("error" in r) return r.error;
  const { userId } = r;

  const body = await req.json().catch(() => ({}));
  const { id, reply, status, notify } = body as {
    id?: string;
    reply?: string;
    status?: string;
    notify?: boolean;
  };
  const respuesta = typeof reply === "string" ? reply.trim().slice(0, 4000) : "";
  if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });
  if (status && !STATUSES.includes(status as (typeof STATUSES)[number])) {
    return NextResponse.json({ error: "Estado inválido." }, { status: 400 });
  }
  if (!respuesta && !status) {
    return NextResponse.json({ error: "Nada que actualizar." }, { status: 400 });
  }

  try {
    const { db } = await import("@/lib/db");
    const pqrs = await db.pqrs.findFirst({
      where: { id, userId },
      select: { id: true, code: true, status: true, propertyId: true, residentContact: true, subject: true, property: { select: { name: true } } },
    });
    if (!pqrs) return NextResponse.json({ error: "Solicitud no encontrada" }, { status: 404 });

    if (respuesta && !status && pqrs.status === "cerrado") {
      return NextResponse.json({ error: "Esta solicitud está cerrada. Reábrela para responder." }, { status: 409 });
    }

    // Doble clic o reintento: la misma respuesta no se guarda (ni se manda por correo) dos veces.
    const turno = respuesta ? await tomarTurno("pqrs-respuesta", [id, respuesta], 2 * 60 * 1000) : null;
    if (turno && !turno.ok) {
      return turno.noDisponible
        ? NextResponse.json({ error: "Servicio temporalmente no disponible. Intenta de nuevo en unos segundos." }, { status: 503 })
        : NextResponse.json({ ok: true, notified: false, repetida: true });
    }

    // Responder pasa de «radicado» a «en proceso»; en cualquier otro estado la respuesta no lo devuelve hacia atrás.
    const newStatus = status || (respuesta && pqrs.status === "radicado" ? "en_proceso" : undefined);
    try {
      // La respuesta y el estado van juntos: a medias, el administrador reintentaba y el residente la veía dos veces.
      await db.$transaction([
        ...(respuesta ? [db.pqrsMessage.create({ data: { pqrsId: id, fromAdmin: true, content: respuesta } })] : []),
        db.pqrs.update({ where: { id }, data: newStatus ? { status: newStatus } : { updatedAt: new Date() } }),
      ]);
    } catch (e) {
      if (turno?.ok) await turno.soltar();
      throw e;
    }

    if (respuesta) {
      await registrarEvento({
        userId,
        propertyId: pqrs.propertyId,
        modulo: "pqrs",
        accion: "pqrs_respondida",
        resumen: `PQRS ${pqrs.code} respondida por la administración: ${pqrs.subject.slice(0, 100)}`,
        refType: "Pqrs",
        refId: pqrs.id,
      });
    }
    if (status) {
      await registrarEvento({
        userId,
        propertyId: pqrs.propertyId,
        modulo: "pqrs",
        accion: "pqrs_estado",
        resumen: `PQRS ${pqrs.code} pasó a estado ${status}: ${pqrs.subject.slice(0, 100)}`,
        refType: "Pqrs",
        refId: pqrs.id,
      });
    }

    // Aviso por correo, si se pidió y el residente dejó una dirección (el campo es libre: puede traer también el teléfono).
    if (!notify || !respuesta) return NextResponse.json({ ok: true, notified: false });
    const destino = correoEnTexto(pqrs.residentContact);
    if (!destino) return NextResponse.json({ ok: true, notified: false, motivoSinAviso: "El residente no dejó un correo válido: verá la respuesta en su portal." });

    // La respuesta ya quedó guardada: si el correo falla se dice, pero la petición no falla (repetirla la duplicaría).
    try {
      const { sendAnnouncementEmails, textToEmailHtml } = await import("@/lib/email");
      const { getEmailQuota, reservarEmails, liberarEmails } = await import("@/lib/email-quota");
      const { checkSubscriptionAccess } = await import("@/lib/usage");

      // Cuenta contra el cupo mensual como cualquier otro correo, con la misma reserva atómica.
      const access = await checkSubscriptionAccess(userId);
      const reserva = await reservarEmails(userId, 1, await getEmailQuota(userId, access.status === "beta"));
      if (!reserva.allowed) {
        return NextResponse.json({ ok: true, notified: false, quotaReached: !reserva.unavailable, motivoSinAviso: reserva.reason });
      }

      const admin = await db.user.findUnique({
        where: { id: userId },
        select: { name: true, email: true, company: true, logoUrl: true, brandColor: true },
      });
      let enviados = 0;
      try {
        const res = await sendAnnouncementEmails({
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
        enviados = res.sent;
      } finally {
        if (enviados === 0) await liberarEmails(userId, 1);
      }
      return NextResponse.json({
        ok: true,
        notified: enviados > 0,
        ...(enviados > 0 ? {} : { motivoSinAviso: "No se pudo enviar el correo: el residente la verá en su portal." }),
      });
    } catch (e) {
      console.error("[pqrs notify]", e);
      return NextResponse.json({ ok: true, notified: false, motivoSinAviso: "No se pudo enviar el correo: el residente la verá en su portal." });
    }
  } catch (e) {
    console.error("[pqrs PATCH]", e);
    return NextResponse.json({ error: "Error al actualizar" }, { status: 500 });
  }
}
