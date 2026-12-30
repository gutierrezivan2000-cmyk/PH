export const runtime = "nodejs";
export const maxDuration = 300; // hasta 1.000 unidades = 10 lotes de correo

import { NextRequest, NextResponse } from "next/server";
import { requireAcceso } from "@/lib/cartera-server";
import { randomBytes } from "node:crypto";
import { urlBase } from "@/lib/app-url";
import { correoEnviable } from "@/lib/correos";
import { tomarTurno, type Turno } from "@/lib/una-sola-vez";

const IS_DEMO = process.env.DEMO_MODE === "true";

function newToken(): string {
  return randomBytes(15).toString("base64url");
}

/**
 * Email residents their portal link. Body { propertyId, unitId? }:
 * one unit or every unit in the property that has an email. Generates a token
 * on the fly for any unit missing one. Counts against the monthly email quota.
 */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true, sent: 0 });

  const r = await requireAcceso();
  if ("error" in r) return r.error;
  const { userId, accessStatus } = r;

  const body = await req.json().catch(() => ({}));
  const { propertyId, unitId } = body as { propertyId?: string; unitId?: string };
  if (!propertyId) {
    return NextResponse.json({ error: "propertyId requerido" }, { status: 400 });
  }

  // Los enlaces salen con la dirección configurada, no con la cabecera Host (en el panel de administración puede ser otro
  // subdominio). Se resuelve ANTES de generar tokens o gastar cupo: sin dirección en producción no se manda nada.
  let origin: string;
  try {
    origin = urlBase();
  } catch (e) {
    console.error("[portal send] no hay dirección pública configurada; no se envían los enlaces:", e);
    return NextResponse.json(
      { error: "No se pueden enviar los enlaces en este momento: falta configurar la dirección pública de la aplicación. Avisa a soporte." },
      { status: 500 }
    );
  }

  let turno: Turno | null = null;
  let reservados = 0;
  try {
    const { db } = await import("@/lib/db");
    const property = await db.property.findFirst({
      where: { id: propertyId, userId },
      select: { id: true, name: true },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const conCorreo = await db.unit.findMany({
      where: unitId
        ? { id: unitId, propertyId, email: { not: null } }
        : { propertyId, email: { not: null } },
      select: { id: true, label: true, email: true, portalToken: true },
    });
    const units = conCorreo.filter((u) => correoEnviable(u.email));
    if (units.length === 0) {
      return NextResponse.json(
        { error: conCorreo.length ? "El correo registrado está mal escrito. Corrígelo con «Editar datos» y vuelve a enviar el enlace." : "No hay unidades con correo registrado para enviar el enlace." },
        { status: 400 }
      );
    }

    // Doble clic: el mismo envío no sale dos veces seguidas.
    turno = await tomarTurno("portal-enlaces", [userId, propertyId, unitId ?? "todas"], 60_000);
    if (!turno.ok) {
      return NextResponse.json(
        { error: turno.noDisponible ? "Servicio temporalmente no disponible. Intenta de nuevo en unos segundos." : "Los enlaces se acaban de enviar. Espera un minuto antes de repetirlo." },
        { status: turno.noDisponible ? 503 : 429 }
      );
    }

    // Cupo mensual (un correo por unidad), reservado de forma atómica antes de enviar.
    const { getEmailQuota, reservarEmails, liberarEmails } = await import("@/lib/email-quota");
    const quota = await reservarEmails(userId, units.length, await getEmailQuota(userId, accessStatus === "beta"));
    if (!quota.allowed) {
      await turno.soltar();
      return NextResponse.json({ error: quota.reason, ...(quota.unavailable ? {} : { code: "email_quota" }) }, { status: quota.unavailable ? 503 : 403 });
    }
    reservados = units.length;

    // Ensure every target unit has a token. Solo si sigue sin él: dos envíos a la vez no pueden pisarse el enlace (el que ya salió
    // por correo quedaría muerto), y si no se pudo guardar no se manda un enlace que no abre.
    for (const u of units) {
      if (u.portalToken) continue;
      const t = newToken();
      const guardado = await db.unit.updateMany({ where: { id: u.id, portalToken: null }, data: { portalToken: t } }).catch(() => ({ count: 0 }));
      u.portalToken = guardado.count === 1
        ? t
        : (await db.unit.findUnique({ where: { id: u.id }, select: { portalToken: true } }).catch(() => null))?.portalToken ?? null;
    }

    const admin = await db.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true, company: true, logoUrl: true, brandColor: true },
    });

    const recipients = units
      .filter((u) => u.portalToken)
      .map((u) => ({ email: correoEnviable(u.email)!, url: `${origin}/u/${u.portalToken}`, unitLabel: u.label }));

    const { sendPortalLinkEmails } = await import("@/lib/email");
    const { sent, failed, failedUnits } = await sendPortalLinkEmails({
      recipients,
      propertyName: property.name,
      senderName: admin?.company || admin?.name || "Administración",
      replyTo: admin?.email || undefined,
      logoUrl: admin?.logoUrl,
      brandColor: admin?.brandColor,
    });

    await liberarEmails(userId, reservados - sent);
    reservados = 0;
    if (sent === 0) {
      await turno.soltar();
      return NextResponse.json({ error: "No se pudo enviar el enlace. Intenta de nuevo." }, { status: 502 });
    }
    // ok:false cuando hubo fallos parciales — antes siempre iba true y la UI
    // pintaba el mensaje verde de éxito aunque no hubiera salido ningún correo.
    // También se nombran las que ni se intentaron: correo mal escrito o enlace que no se pudo guardar.
    const descartadas = conCorreo.filter((u) => !correoEnviable(u.email) || !u.portalToken).map((u) => u.label);
    const total = failed + descartadas.length;
    return NextResponse.json({ ok: total === 0, sent, failed: total, failedUnits: [...failedUnits, ...descartadas] });
  } catch (error) {
    console.error("[portal send]", error);
    if (reservados > 0) await (await import("@/lib/email-quota")).liberarEmails(userId, reservados);
    if (turno?.ok) await turno.soltar();
    return NextResponse.json({ error: "Error al enviar los enlaces" }, { status: 500 });
  }
}
