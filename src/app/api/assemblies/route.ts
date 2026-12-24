export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { exigirModulo } from "@/lib/modulos-acceso";
import { registrarEvento } from "@/lib/agentes/eventos";
import { evaluarAntelacion } from "@/lib/compliance";
import { ACCIONES_DE_ASAMBLEA, transicionDeAsamblea, type AccionDeAsamblea } from "@/lib/convocatoria";
import { fechaEnBogota } from "@/lib/dias-habiles";

const IS_DEMO = process.env.DEMO_MODE === "true";

const TYPES = ["ordinaria", "extraordinaria"] as const;
const MODALITIES = ["presencial", "virtual", "mixta"] as const;

const NOMBRE_DE_ACCION: Record<AccionDeAsamblea, string> = {
  mark_convoked: "convocatoria enviada",
  acta_ready: "acta publicada",
  mark_done: "marcada como realizada",
  cancel: "cancelada",
  restore: "restaurada",
};

export async function GET(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  {
    const puerta = await exigirModulo("asambleas");
    if ("error" in puerta) return puerta.error;
  }
  if (IS_DEMO) {
    const { getDemoAssemblies } = await import("@/lib/demo-store");
    return NextResponse.json({
      assemblies: getDemoAssemblies(req.nextUrl.searchParams.get("propertyId")),
    });
  }

  try {
    const { db } = await import("@/lib/db");
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();

    const propertyId = req.nextUrl.searchParams.get("propertyId");
    const where: { userId: string; propertyId?: string } = { userId: session.user.id };
    if (propertyId) where.propertyId = propertyId;

    const assemblies = await db.assembly.findMany({
      where,
      orderBy: { date: "desc" },
      take: 50,
      include: { property: { select: { name: true } } },
    });
    return NextResponse.json({ assemblies });
  } catch (error) {
    console.error("[assemblies GET]", error);
    return NextResponse.json({ error: "Error al cargar asambleas" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  {
    const puerta = await exigirModulo("asambleas", { escribe: true });
    if ("error" in puerta) return puerta.error;
  }

  const body = await req.json().catch(() => ({}));
  const { propertyId, type, date, modality, location, agenda } = body as {
    propertyId?: string;
    type?: string;
    date?: string; // ISO datetime
    modality?: string;
    location?: string;
    agenda?: string[];
  };

  if (!propertyId || !TYPES.includes(type as (typeof TYPES)[number])) {
    return NextResponse.json({ error: "Tipo de asamblea inválido." }, { status: 400 });
  }
  const when = date ? new Date(date) : null;
  if (!when || Number.isNaN(when.getTime())) {
    return NextResponse.json({ error: "Fecha y hora inválidas." }, { status: 400 });
  }
  if (!MODALITIES.includes((modality || "presencial") as (typeof MODALITIES)[number])) {
    return NextResponse.json({ error: "Modalidad inválida." }, { status: 400 });
  }
  // Una convocatoria sin lugar (o sin enlace) no le sirve al propietario, y la asamblea no se puede editar después de creada.
  const lugar = typeof location === "string" ? location.trim().slice(0, 300) : "";
  if (!lugar) {
    return NextResponse.json(
      { error: modality === "virtual" ? "Indica el enlace de la reunión." : "Indica el lugar de la asamblea." },
      { status: 400 }
    );
  }
  const agendaItems = (Array.isArray(agenda) ? agenda : [])
    .map((s) => String(s).trim().slice(0, 300))
    .filter(Boolean)
    .slice(0, 40);
  if (agendaItems.length === 0) {
    return NextResponse.json(
      { error: "El orden del día necesita al menos un punto." },
      { status: 400 }
    );
  }

  if (IS_DEMO) return NextResponse.json({ ok: true, demo: true }, { status: 201 });

  try {
    const { db } = await import("@/lib/db");
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { checkSubscriptionAccess } = await import("@/lib/usage");

    const access = await checkSubscriptionAccess(session.user.id);
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.reason || "Necesitas una suscripción activa." },
        { status: 403 }
      );
    }

    const property = await db.property.findFirst({
      where: { id: propertyId, userId: session.user.id },
      select: { id: true },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const assembly = await db.assembly.create({
      data: {
        userId: session.user.id,
        propertyId,
        type: type as string,
        date: when,
        modality: (modality || "presencial") as string,
        location: lugar,
        agenda: agendaItems,
      },
    });

    // Antelación en días de calendario de Bogotá (Art. 39: ≥15 para la ordinaria), si se enviara hoy.
    const antelacion = evaluarAntelacion(assembly.type, fechaEnBogota(when), fechaEnBogota(new Date()));

    await registrarEvento({
      userId: session.user.id,
      propertyId,
      modulo: "asambleas",
      accion: "asamblea_creada",
      resumen: `Asamblea ${assembly.type} (${assembly.modality}) programada para el ${fechaEnBogota(assembly.date)}`,
      refType: "Assembly",
      refId: assembly.id,
    });

    return NextResponse.json(
      { ok: true, id: assembly.id, daysNotice: antelacion.dias, antelacion },
      { status: 201 }
    );
  } catch (error) {
    console.error("[assemblies POST]", error);
    return NextResponse.json({ error: "Error al crear la asamblea" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  {
    const puerta = await exigirModulo("asambleas", { escribe: true });
    if ("error" in puerta) return puerta.error;
  }

  const body = await req.json().catch(() => ({}));
  const { id, action } = body as { id?: string; action?: string };
  if (!id || !(ACCIONES_DE_ASAMBLEA as readonly string[]).includes(action || "")) {
    return NextResponse.json({ error: "Parámetros inválidos." }, { status: 400 });
  }

  if (IS_DEMO) return NextResponse.json({ ok: true });

  try {
    const { db } = await import("@/lib/db");
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();

    // Igual que al crear: sin suscripción activa no se cambia el estado de una asamblea (convocar, cerrar, cancelar).
    const { checkSubscriptionAccess } = await import("@/lib/usage");
    const access = await checkSubscriptionAccess(session.user.id);
    if (!access.allowed) {
      return NextResponse.json({ error: access.reason || "Necesitas una suscripción activa." }, { status: 403 });
    }

    const existing = await db.assembly.findFirst({
      where: { id, userId: session.user.id },
      select: { id: true, propertyId: true, type: true, date: true, status: true, convokedAt: true, actaReadyAt: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Asamblea no encontrada" }, { status: 404 });
    }

    const accion = action as AccionDeAsamblea;
    const cambio = transicionDeAsamblea(existing, accion);
    if (!cambio.ok) return NextResponse.json({ error: cambio.error }, { status: 409 });
    if (!cambio.cambios) return NextResponse.json({ ok: true }); // ya estaba así: repetir la acción no cambia nada

    // Solo si sigue como se leyó: dos clics a la vez no pueden pisar la fecha de envío ni revivir una cancelada.
    const hecho = await db.assembly.updateMany({
      where: { id, userId: session.user.id, status: existing.status, convokedAt: existing.convokedAt, actaReadyAt: existing.actaReadyAt },
      data: cambio.cambios,
    });
    if (hecho.count !== 1) return NextResponse.json({ ok: true });
    await registrarEvento({
      userId: session.user.id,
      propertyId: existing.propertyId,
      modulo: "asambleas",
      accion: `asamblea_${action}`,
      resumen: `Asamblea ${existing.type} del ${fechaEnBogota(existing.date)}: ${NOMBRE_DE_ACCION[accion]}`,
      refType: "Assembly",
      refId: existing.id,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[assemblies PATCH]", error);
    return NextResponse.json({ error: "Error al actualizar" }, { status: 500 });
  }
}
