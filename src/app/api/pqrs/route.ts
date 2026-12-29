export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { requireCartera } from "@/lib/cartera-server";
import { registrarEvento } from "@/lib/agentes/eventos";
import { ESTADOS_ABIERTOS, ESTADOS_DE_PQRS, plazoDePqrs } from "@/lib/pqrs";
import { MENSAJE_DE_CERRADA, cambiarPqrs, type EstadoDePqrs } from "@/lib/pqrs-respuesta";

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

  const acceso = await requireCartera("pqrs");
  if ("error" in acceso) return acceso.error;
  const { userId } = acceso;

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
    const r = await cambiarPqrs({ userId, cual: { id }, respuesta, estado: (status as EstadoDePqrs | undefined) || null, avisar: Boolean(notify) });
    if (r.tipo === "no_encontrada") return NextResponse.json({ error: "Solicitud no encontrada" }, { status: 404 });
    if (r.tipo === "cerrada") return NextResponse.json({ error: MENSAJE_DE_CERRADA }, { status: 409 });
    if (r.tipo === "no_disponible") return NextResponse.json({ error: "Servicio temporalmente no disponible. Intenta de nuevo en unos segundos." }, { status: 503 });
    if (r.tipo === "repetida") return NextResponse.json({ ok: true, notified: false, repetida: true });

    const evento = { userId, propertyId: r.solicitud.propertyId, modulo: "pqrs" as const, refType: "Pqrs", refId: r.solicitud.id };
    if (respuesta) {
      await registrarEvento({ ...evento, accion: "pqrs_respondida", resumen: `PQRS ${r.solicitud.code} respondida por la administración: ${r.solicitud.subject.slice(0, 100)}` });
    }
    if (status) {
      await registrarEvento({ ...evento, accion: "pqrs_estado", resumen: `PQRS ${r.solicitud.code} pasó a estado ${status}: ${r.solicitud.subject.slice(0, 100)}` });
    }
    return NextResponse.json({
      ok: true,
      notified: r.notificado,
      ...(r.cuotaAgotada !== undefined ? { quotaReached: r.cuotaAgotada } : {}),
      ...(r.motivoSinAviso ? { motivoSinAviso: r.motivoSinAviso } : {}),
    });
  } catch (e) {
    console.error("[pqrs PATCH]", e);
    return NextResponse.json({ error: "Error al actualizar" }, { status: 500 });
  }
}
