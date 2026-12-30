export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseNumericToken, parseTelefono, partirLineaDeUnidad } from "@/lib/cartera";
import { registrarEvento } from "@/lib/agentes/eventos";

// Sin anclas: sirve para BUSCAR un correo dentro de una línea suelta
// ("Apto 101, María, maria@x.com"). No vale para validar.
// Cuantificadores acotados + entrada truncada antes de comparar: sin ancla, el
// motor reintenta desde cada posición y en una cadena larga sin "@" costaba
// O(n²) (ReDoS).
const EMAIL_RE = /[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,255}\.[a-zA-Z]{2,24}/;
const MAX_LARGO_CORREO = 254;
const MAX_LARGO_LINEA = 500;
// Anclada: la cadena entera tiene que ser un correo. Con la de arriba,
// `test("María Pérez maria@x.com")` daba true y se guardaba la CELDA COMPLETA
// como email; luego Resend rechazaba el lote entero de hasta 100 destinatarios
// y ningún residente recibía su enlace.
const EMAIL_EXACT_RE = /^[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,255}\.[a-zA-Z]{2,24}$/;

/** Devuelve un correo limpio a partir de una celda, o null si no hay ninguno. */
function extractEmail(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim().toLowerCase().slice(0, MAX_LARGO_CORREO);
  if (EMAIL_EXACT_RE.test(v)) return v.slice(0, 120);
  // La celda trae texto alrededor ("María Pérez maria@x.com"): quédate solo
  // con la primera dirección, nunca con la cadena entera.
  const m = v.match(EMAIL_RE);
  return m ? m[0].slice(0, 120) : null;
}
const MAX_UNITS_PER_PROPERTY = 1000;
/** El tope que ya usan la importación y la edición. */
const CUOTA_MAXIMA = 100_000_000;

/**
 * Lo que identifica a una unidad dentro de la propiedad es su nombre, no el correo: importar dos veces el mismo listado duplicaba
 * todas las unidades sin correo (y sus cuotas al causar), y el segundo apartamento de un mismo dueño se omitía por tener su correo.
 */
const claveDeUnidad = (label: string) => label.trim().toLowerCase().replace(/\s+/g, " ");
const YA_EXISTE = "Ya hay otra unidad con ese nombre en esta copropiedad.";

/**
 * El teléfono de una celda, en dígitos: el mismo que guardan las importaciones. null si la celda está vacía y undefined si no es UN
 * teléfono (dos números pegados formaban uno que no existe).
 */
function telefonoDe(raw: unknown): string | null | undefined {
  const t = raw === null || raw === undefined ? "" : String(raw).trim();
  if (!t) return null;
  const nacional = parseTelefono(t);
  if (nacional) return nacional;
  const digitos = t.replace(/[^\d]/g, "");
  return digitos.length >= 7 && digitos.length <= 15 && /^[+\d\s().-]+$/.test(t) ? digitos : undefined;
}

async function ownedProperty(propertyId: string, userId: string) {
  return db.property.findFirst({
    where: { id: propertyId, userId },
    select: { id: true },
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ propertyId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const { propertyId } = await params;

    // Before the ownership check: in demo mode `db` is a stub, so
    // ownedProperty() throws and this branch was never reached.
    if (process.env.DEMO_MODE === "true") {
      const { getDemoUnits } = await import("@/lib/demo-store");
      return NextResponse.json(getDemoUnits(propertyId));
    }

    const property = await ownedProperty(propertyId, session.user.id);
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }
    const units = await db.unit.findMany({
      where: { propertyId },
      orderBy: { label: "asc" },
    });
    return NextResponse.json(units);
  } catch (error) {
    console.error("[api/units GET]", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

/**
 * Bulk add from pasted lines. Each line: "Apto 101, María Pérez, maria@x.com"
 * (separators: comma / semicolon / tab). The email is detected anywhere in the
 * line; the first non-email token is the label, the second the resident name.
 * Lines whose unit already exists in this property are skipped.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ propertyId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const { propertyId } = await params;
    // Demo data is a shared, read-only fixture — a mutation here would leak
    // across every visitor and desync the seeded cartera.
    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json(
        { error: "Las unidades del demo son de ejemplo y no se pueden modificar. Crea tu cuenta para gestionar las tuyas." },
        { status: 403 }
      );
    }
    const property = await ownedProperty(propertyId, session.user.id);
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();

    const body = await req.json().catch(() => ({}));

    // ── Structured create (from the AI file import, after admin review) ──
    if (Array.isArray(body.units)) {
      const incoming = body.units.slice(0, MAX_UNITS_PER_PROPERTY) as Array<Record<string, unknown>>;
      const existentes = await db.unit.findMany({ where: { propertyId }, select: { label: true } });
      const conocidas = new Set(existentes.map((u) => claveDeUnidad(u.label)));
      const rows: {
        propertyId: string; userId: string; label: string;
        residentName: string | null; email: string | null; phone: string | null;
        monthlyFee: number | null; coeficiente: number | null;
      }[] = [];
      let skippedS = 0;
      for (const u of incoming) {
        const label = typeof u.label === "string" ? u.label.trim().slice(0, 60) : "";
        if (!label) { skippedS++; continue; }
        if (conocidas.has(claveDeUnidad(label))) { skippedS++; continue; }
        conocidas.add(claveDeUnidad(label));
        const email = extractEmail(u.email);
        const phoneDigits = u.phone != null ? String(u.phone).replace(/[^\d]/g, "").slice(0, 15) : "";
        const coef = Number(u.coeficiente);
        const fee = Number(u.monthlyFee);
        rows.push({
          propertyId,
          userId: session.user.id,
          label,
          residentName: typeof u.residentName === "string" ? u.residentName.trim().slice(0, 100) || null : null,
          email,
          phone: phoneDigits.length >= 7 ? phoneDigits : null,
          coeficiente: Number.isFinite(coef) && coef > 0 && coef <= 100 ? coef : null,
          monthlyFee: Number.isFinite(fee) && fee >= 0 && fee <= 100_000_000 ? Math.round(fee) : null,
        });
      }
      if (existentes.length + rows.length > MAX_UNITS_PER_PROPERTY) {
        return NextResponse.json({ error: `Máximo ${MAX_UNITS_PER_PROPERTY} unidades por propiedad.` }, { status: 400 });
      }
      if (rows.length > 0) {
        await db.unit.createMany({ data: rows });
        await registrarEvento({
          userId: session.user.id,
          propertyId,
          modulo: "residentes",
          accion: "unidades_importadas",
          resumen: `${rows.length} unidades importadas desde archivo${skippedS ? ` (${skippedS} omitidas)` : ""}`,
        });
      }
      return NextResponse.json({ created: rows.length, skipped: skippedS }, { status: 201 });
    }

    const lines = String(body.lines || "")
      .split(/\r?\n/)
      .map((l) => l.trim().slice(0, MAX_LARGO_LINEA))
      .filter(Boolean)
      .slice(0, MAX_UNITS_PER_PROPERTY);

    if (lines.length === 0) {
      return NextResponse.json({ error: "No hay líneas para importar." }, { status: 400 });
    }

    const existentes = await db.unit.findMany({ where: { propertyId }, select: { label: true, email: true } });
    const conocidas = new Set(existentes.map((u) => claveDeUnidad(u.label)));
    const correosConocidos = new Set(existentes.flatMap((u) => (u.email ? [u.email.toLowerCase()] : [])));

    const toCreate: {
      propertyId: string;
      userId: string;
      label: string;
      residentName: string | null;
      email: string | null;
      phone: string | null;
      monthlyFee: number | null;
      coeficiente: number | null;
    }[] = [];
    let skipped = 0;

    for (const line of lines) {
      const emailMatch = line.match(EMAIL_RE);
      const email = emailMatch ? emailMatch[0].toLowerCase() : null;
      // Numeric tokens become cuota (>=1000) / coeficiente (<100); the rest
      // are label + resident name. E.g. "Apto 101, María, maria@x.com, 1,25, 350.000".
      let monthlyFee: number | null = null;
      let coeficiente: number | null = null;
      let phone: string | null = null;
      const textTokens: string[] = [];
      for (const t of partirLineaDeUnidad(line)) {
        if (EMAIL_RE.test(t)) continue;
        // El teléfono antes que la cuota: «3001112233» se tomaba como una cuota de $3.001 millones y la importación entera fallaba.
        const tel = parseTelefono(t);
        if (tel) {
          phone ??= tel;
          continue;
        }
        const num = parseNumericToken(t);
        if (num?.kind === "fee" && monthlyFee === null) {
          monthlyFee = num.value <= CUOTA_MAXIMA ? num.value : null;
        } else if (num?.kind === "coef" && coeficiente === null) {
          coeficiente = num.value;
        } else if (!num) {
          textTokens.push(t);
        }
      }
      const label =
        textTokens[0]?.slice(0, 60) ||
        (email ? email.split("@")[0].slice(0, 60) : "");
      if (!label && !email) {
        skipped++;
        continue;
      }
      // Una línea que solo trae el correo no nombra la unidad: ahí sí manda el correo.
      if (conocidas.has(claveDeUnidad(label)) || (!textTokens[0] && email && correosConocidos.has(email))) {
        skipped++;
        continue;
      }
      conocidas.add(claveDeUnidad(label));
      if (email) correosConocidos.add(email);
      toCreate.push({
        propertyId,
        userId: session.user.id,
        label: label || "Unidad",
        residentName: textTokens[1]?.slice(0, 100) || null,
        email,
        phone,
        monthlyFee,
        coeficiente,
      });
    }

    if (existentes.length + toCreate.length > MAX_UNITS_PER_PROPERTY) {
      return NextResponse.json(
        { error: `Máximo ${MAX_UNITS_PER_PROPERTY} unidades por propiedad.` },
        { status: 400 }
      );
    }
    if (toCreate.length > 0) {
      await db.unit.createMany({ data: toCreate });
      await registrarEvento({
        userId: session.user.id,
        propertyId,
        modulo: "residentes",
        accion: "unidades_creadas",
        resumen: `${toCreate.length} unidades agregadas${skipped ? ` (${skipped} omitidas)` : ""}`,
      });
    }

    return NextResponse.json({ created: toCreate.length, skipped }, { status: 201 });
  } catch (error) {
    console.error("[api/units POST]", error);
    return NextResponse.json({ error: "Error al importar unidades" }, { status: 500 });
  }
}

/** Edit a single unit: la cuota y el coeficiente desde Cartera; el nombre, el residente y sus datos de contacto desde Residentes. */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ propertyId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const { propertyId } = await params;
    // Demo data is a shared, read-only fixture — a mutation here would leak
    // across every visitor and desync the seeded cartera.
    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json(
        { error: "Las unidades del demo son de ejemplo y no se pueden modificar. Crea tu cuenta para gestionar las tuyas." },
        { status: 403 }
      );
    }
    const property = await ownedProperty(propertyId, session.user.id);
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const body = await req.json().catch(() => ({}));
    const { id, label, residentName, email, phone, monthlyFee, coeficiente } = body as {
      id?: string;
      label?: string;
      residentName?: string | null;
      email?: string | null;
      phone?: string | null;
      monthlyFee?: number | null;
      coeficiente?: number | null;
    };
    if (!id) return NextResponse.json({ error: "ID requerido" }, { status: 400 });

    const unit = await db.unit.findFirst({ where: { id, propertyId }, select: { id: true, label: true } });
    if (!unit) {
      return NextResponse.json({ error: "Unidad no encontrada" }, { status: 404 });
    }

    const data: Record<string, unknown> = {};
    if (label !== undefined) {
      const l = String(label).trim().slice(0, 60);
      if (!l) return NextResponse.json({ error: "El nombre de la unidad no puede quedar vacío." }, { status: 400 });
      // El nombre identifica a la unidad: dos iguales harían que una importación o un pago cayera en la que no es.
      if (claveDeUnidad(l) !== claveDeUnidad(unit.label ?? "")) {
        const otras = await db.unit.findMany({ where: { propertyId, id: { not: id } }, select: { label: true } });
        if (otras.some((u) => claveDeUnidad(u.label) === claveDeUnidad(l))) return NextResponse.json({ error: YA_EXISTE }, { status: 409 });
      }
      data.label = l;
    }
    if (residentName !== undefined) {
      data.residentName = residentName ? String(residentName).trim().slice(0, 100) : null;
    }
    if (email !== undefined) {
      const e = email ? String(email).trim().toLowerCase() : null;
      // Largo antes del regex: no se evalúa sobre cadenas enormes.
      if (e && (e.length > MAX_LARGO_CORREO || !EMAIL_EXACT_RE.test(e))) {
        return NextResponse.json({ error: "Correo inválido." }, { status: 400 });
      }
      data.email = e;
    }
    if (phone !== undefined) {
      const tel = telefonoDe(phone);
      if (tel === undefined) {
        return NextResponse.json({ error: "Teléfono inválido. Escribe un solo número, por ejemplo 300 123 4567." }, { status: 400 });
      }
      data.phone = tel;
    }
    if (monthlyFee !== undefined) {
      if (monthlyFee === null) {
        data.monthlyFee = null;
      } else {
        const f = Math.round(Number(monthlyFee));
        if (!Number.isFinite(f) || f < 0 || f > 100_000_000) {
          return NextResponse.json({ error: "Cuota inválida." }, { status: 400 });
        }
        data.monthlyFee = f || null;
      }
    }
    if (coeficiente !== undefined) {
      if (coeficiente === null) {
        data.coeficiente = null;
      } else {
        const c = Number(coeficiente);
        if (!Number.isFinite(c) || c < 0 || c > 100) {
          return NextResponse.json({ error: "Coeficiente inválido (0-100)." }, { status: 400 });
        }
        data.coeficiente = c || null;
      }
    }

    const updated = await db.unit.update({ where: { id }, data });
    if (["label", "residentName", "email", "phone"].some((c) => c in data)) {
      await registrarEvento({
        userId: session.user.id,
        propertyId,
        modulo: "residentes",
        accion: "unidad_editada",
        resumen: `Datos de ${updated.label ?? unit.label ?? "una unidad"} actualizados`,
        refType: "Unit",
        refId: id,
      });
    }
    return NextResponse.json(updated);
  } catch (error) {
    console.error("[api/units PATCH]", error);
    return NextResponse.json({ error: "Error al actualizar la unidad" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ propertyId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }
    const { propertyId } = await params;
    // Demo data is a shared, read-only fixture — a mutation here would leak
    // across every visitor and desync the seeded cartera.
    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json(
        { error: "Las unidades del demo son de ejemplo y no se pueden modificar. Crea tu cuenta para gestionar las tuyas." },
        { status: 403 }
      );
    }
    const property = await ownedProperty(propertyId, session.user.id);
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const unitId = req.nextUrl.searchParams.get("id");
    const all = req.nextUrl.searchParams.get("all") === "true";
    if (!unitId && !all) {
      return NextResponse.json({ error: "ID requerido" }, { status: 400 });
    }

    // GUARD: deleting a Unit cascades to its Charge and UnitPayment rows —
    // i.e. it destroys the unit's whole financial history, which backs the
    // estado de cuenta and the administrator's debt certification (Art. 48,
    // Ley 675). Never let that happen from a "remove recipient" click.
    const scope = unitId ? { id: unitId, propertyId } : { propertyId };
    const targets = await db.unit.findMany({ where: scope, select: { id: true, label: true } });
    if (targets.length === 0) {
      return NextResponse.json({ ok: true, deleted: 0 });
    }
    const ids = targets.map((u) => u.id);
    const [chargeCount, paymentCount] = await Promise.all([
      db.charge.count({ where: { unitId: { in: ids } } }),
      db.unitPayment.count({ where: { unitId: { in: ids } } }),
    ]);
    if (chargeCount > 0 || paymentCount > 0) {
      const who = unitId ? `La unidad ${targets[0].label}` : "Algunas unidades";
      return NextResponse.json(
        {
          error: `${who} tiene movimientos de cartera (${chargeCount} cobros y ${paymentCount} pagos). No se puede eliminar sin borrar su historial financiero, que respalda los estados de cuenta. Si el residente cambió, usa «Editar datos» en Residentes en vez de eliminarla.`,
          code: "unit_has_cartera",
        },
        { status: 409 }
      );
    }

    await db.unit.deleteMany({ where: scope });
    await registrarEvento({
      userId: session.user.id,
      propertyId,
      modulo: "residentes",
      accion: "unidades_eliminadas",
      resumen: unitId ? `Unidad ${targets[0].label} eliminada` : `${targets.length} unidades eliminadas`,
    });
    return NextResponse.json({ ok: true, deleted: targets.length });
  } catch (error) {
    console.error("[api/units DELETE]", error);
    return NextResponse.json({ error: "Error al eliminar" }, { status: 500 });
  }
}
