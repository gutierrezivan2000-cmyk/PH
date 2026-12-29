export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

/**
 * Abre un documento de una copropiedad (reglamento, manual…) para quien la administra. Portafolio enlazaba la URL guardada, que es del
 * almacenamiento privado: «Abrir» no abría nada. Es la misma entrega que tiene el portal de residentes, pero con sesión.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ propertyId: string; documentId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Tu sesión terminó. Vuelve a ingresar." }, { status: 401 });
  // En el demo los documentos son de muestra: no hay archivo que abrir.
  if (process.env.DEMO_MODE === "true") return NextResponse.json({ error: "En el demo los documentos no se pueden abrir." }, { status: 404 });

  const { propertyId, documentId } = await params;
  try {
    const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
    await ensureAdminSchema();
    const { db } = await import("@/lib/db");
    const doc = await db.propertyDocument.findFirst({
      where: { id: documentId, propertyId, property: { userId: session.user.id } },
      select: { name: true, url: true, mimeType: true },
    });
    if (!doc) return NextResponse.json({ error: "Documento no encontrado" }, { status: 404 });
    const { servirDocumento } = await import("@/lib/servir-documento");
    return await servirDocumento(doc, propertyId, session.user.id);
  } catch (e) {
    console.error("[properties/documents GET uno]", e);
    return NextResponse.json({ error: "No se pudo abrir el documento. Intenta de nuevo." }, { status: 500 });
  }
}
