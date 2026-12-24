export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { registrarEvento } from "@/lib/agentes/eventos";
import { TIPOS_DE_PQRS as TYPES, plazoDePqrs, textoDelPlazo } from "@/lib/pqrs";
import { tomarTurno } from "@/lib/una-sola-vez";

const IS_DEMO = process.env.DEMO_MODE === "true";
const TOKEN_RE = /^[A-Za-z0-9_-]{16,48}$/;

// Radicado: PQR- + 6 unambiguous chars (no 0/O/1/I).
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode(): string {
  const b = randomBytes(6);
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[b[i] % ALPHABET.length];
  return `PQR-${s}`;
}

async function unitFromToken(token: string) {
  const { db } = await import("@/lib/db");
  return db.unit.findUnique({
    where: { portalToken: token },
    select: { id: true, label: true, propertyId: true, property: { select: { userId: true, name: true } } },
  });
}

/** Correo al administrador con la solicitud nueva. Mejor esfuerzo: la PQRS ya quedó radicada y un correo que no sale no la deshace. */
async function avisarAlAdministrador(
  unit: { label: string; property: { userId: string; name: string } },
  q: { code: string; type: string; subject: string; createdAt: Date }
): Promise<void> {
  try {
    const { db } = await import("@/lib/db");
    const admin = await db.user.findUnique({ where: { id: unit.property.userId }, select: { email: true } });
    if (!admin?.email) return;
    const { sendPqrsAlertEmail } = await import("@/lib/email");
    const { urlBase } = await import("@/lib/app-url");
    const plazo = plazoDePqrs({ status: "radicado", createdAt: q.createdAt });
    await sendPqrsAlertEmail({
      to: admin.email,
      code: q.code,
      type: q.type,
      subject: q.subject,
      unitLabel: unit.label,
      propertyName: unit.property.name,
      plazo: plazo ? textoDelPlazo(plazo) : "",
      url: `${urlBase()}/dashboard/pqrs`,
    });
  } catch (e) {
    console.error("[portal pqrs] no se pudo avisar al administrador:", e instanceof Error ? e.message : e);
  }
}

/** List the unit's PQRS (portal view). Query: ?token=... */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (!TOKEN_RE.test(token) || IS_DEMO) return NextResponse.json({ pqrs: [] });

  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const unit = await unitFromToken(token);
    if (!unit) return NextResponse.json({ pqrs: [] });

    const { db } = await import("@/lib/db");
    // Solo lo que el residente necesita ver: nada de ids internos de la administración (userId, propertyId).
    const pqrs = await db.pqrs.findMany({
      where: { unitId: unit.id },
      orderBy: { createdAt: "desc" },
      take: 30,
      select: {
        id: true,
        code: true,
        type: true,
        subject: true,
        status: true,
        createdAt: true,
        updatedAt: true,
        messages: { orderBy: { createdAt: "asc" }, select: { id: true, fromAdmin: true, content: true, createdAt: true } },
      },
    });
    return NextResponse.json({ pqrs });
  } catch (e) {
    console.error("[portal pqrs GET]", e);
    return NextResponse.json({ pqrs: [] });
  }
}

/** Radicate a new PQRS from the portal. */
export async function POST(req: NextRequest) {
  if (IS_DEMO) return NextResponse.json({ ok: true, code: "PQR-DEMO12", demo: true }, { status: 201 });

  const body = await req.json().catch(() => ({}));
  const { token, type, subject, message, residentName, residentContact } = body as {
    token?: string;
    type?: string;
    subject?: string;
    message?: string;
    residentName?: string;
    residentContact?: string;
  };

  if (!token || !TOKEN_RE.test(token)) {
    return NextResponse.json({ error: "Enlace inválido." }, { status: 400 });
  }
  if (!subject?.trim() || !message?.trim()) {
    return NextResponse.json({ error: "Asunto y mensaje son requeridos." }, { status: 400 });
  }
  const kind = TYPES.includes((type || "") as (typeof TYPES)[number]) ? (type as string) : "peticion";

  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const unit = await unitFromToken(token);
    if (!unit) return NextResponse.json({ error: "Enlace inválido." }, { status: 404 });

    // PQRS está en lanzamiento gradual: si no está abierto para el administrador de esta copropiedad, la bandeja de ese
    // administrador muestra «Próximamente» y la solicitud caería en un buzón que nadie abre.
    const { moduloAbiertoParaPropietario } = await import("@/lib/modulos-acceso");
    if (!(await moduloAbiertoParaPropietario("pqrs", unit.property.userId))) {
      return NextResponse.json(
        { error: "Las PQRS en línea no están disponibles por ahora. Escríbele a la administración por WhatsApp." },
        { status: 503 }
      );
    }

    // Never accept a request the administration can no longer read (e.g. their
    // plan no longer covers PQRS) — it would vanish with nobody to answer it.
    const { ownerHasCarteraPlan } = await import("@/lib/cartera-server");
    if (!(await ownerHasCarteraPlan(unit.property.userId, "pqrs"))) {
      return NextResponse.json(
        {
          error:
            "La administración no está recibiendo solicitudes por este medio en este momento. Por favor comunícate directamente con ella.",
          code: "not_available",
        },
        { status: 403 }
      );
    }

    // Anti-spam: 5 radicados/hour per unit + 20/hour per IP.
    const rl1 = await rateLimit(`pqrs:unit:${unit.id}`, { max: 5, windowMs: 60 * 60 * 1000 });
    const rl2 = await rateLimit(`pqrs:ip:${clientIp(req)}`, { max: 20, windowMs: 60 * 60 * 1000 });
    if (!rl1.allowed || !rl2.allowed) {
      return NextResponse.json(
        { error: "Has enviado varias solicitudes en poco tiempo. Intenta más tarde." },
        { status: 429 }
      );
    }

    const { db } = await import("@/lib/db");
    const asunto = subject.trim().replace(/\s+/g, " ").slice(0, 160);
    const texto = message.trim().slice(0, 4000);

    // Doble toque o reintento con mala señal: se devuelve el radicado que ya existe en vez de crear otro.
    const turno = await tomarTurno("pqrs-radicar", [unit.id, kind, asunto, texto], 5 * 60 * 1000);
    if (!turno.ok) {
      const previa = await db.pqrs.findFirst({
        where: { unitId: unit.id, type: kind, subject: asunto },
        orderBy: { createdAt: "desc" },
        select: { code: true },
      });
      if (previa) return NextResponse.json({ ok: true, code: previa.code, repetida: true });
      return NextResponse.json({ error: "Tu solicitud se está radicando. Espera unos segundos y recarga la página." }, { status: 409 });
    }

    // Unique code with a couple retries (solo ante un choque de radicado; cualquier otro error sube).
    let created: { id: string; code: string; createdAt: Date } | null = null;
    try {
      for (let attempt = 0; !created; attempt++) {
        try {
          created = await db.pqrs.create({
            data: {
              userId: unit.property.userId,
              propertyId: unit.propertyId,
              unitId: unit.id,
              unitLabel: unit.label,
              code: newCode(),
              type: kind,
              subject: asunto,
              status: "radicado",
              residentName: residentName?.trim().slice(0, 100) || null,
              residentContact: residentContact?.trim().slice(0, 120) || null,
              messages: { create: { fromAdmin: false, content: texto } },
            },
            select: { id: true, code: true, createdAt: true },
          });
        } catch (e) {
          if ((e as { code?: string })?.code !== "P2002" || attempt >= 3) throw e;
        }
      }
    } catch (e) {
      await turno.soltar();
      throw e;
    }

    await registrarEvento({
      userId: unit.property.userId,
      propertyId: unit.propertyId,
      modulo: "pqrs",
      accion: "pqrs_radicada",
      resumen: `PQRS ${created.code} radicada desde el portal por ${unit.label} (${kind}): ${asunto.slice(0, 100)}`,
      refType: "Pqrs",
      refId: created.id,
      actor: "residente",
    });

    // Sin este aviso, el administrador solo se enteraba si entraba a mirar la bandeja, con el plazo corriendo.
    await avisarAlAdministrador(unit, { ...created, type: kind, subject: asunto });

    return NextResponse.json({ ok: true, code: created.code }, { status: 201 });
  } catch (e) {
    console.error("[portal pqrs POST]", e);
    return NextResponse.json({ error: "No se pudo radicar la solicitud. Intenta de nuevo." }, { status: 500 });
  }
}
