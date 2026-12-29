export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { registrarEvento } from "@/lib/agentes/eventos";
import { MENSAJE_BLOB_AJENO, blobPerteneceA } from "@/lib/blob-owner";
import { esWordAntiguo, mensajeDeWordAntiguo } from "@/lib/parsers/lectura";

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

    if (process.env.DEMO_MODE === "true") {
      const { getDemoDocuments } = await import("@/lib/demo-store");
      return NextResponse.json(getDemoDocuments(propertyId));
    }

    const property = await db.property.findFirst({
      where: { id: propertyId, userId: session.user.id },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const documents = await db.propertyDocument.findMany({
      where: { propertyId },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json(documents);
  } catch (error) {
    console.error("[api/properties/documents] Error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}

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

    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json(
        { error: "El demo es de solo lectura. Crea tu cuenta para guardar cambios." },
        { status: 403 }
      );
    }

    const property = await db.property.findFirst({
      where: { id: propertyId, userId: session.user.id },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    const { type, name, url, size, mimeType } = await req.json();

    if (!type || !name || !url) {
      return NextResponse.json({ error: "Datos incompletos" }, { status: 400 });
    }
    // Un reglamento en .doc quedaba «Subido» y el asistente de los residentes respondía sin haberlo leído.
    if (esWordAntiguo(String(name))) {
      return NextResponse.json({ error: mensajeDeWordAntiguo(String(name).slice(0, 120)) }, { status: 400 });
    }

    // La `url` llega del cuerpo de la petición y después se usa para descargar
    // el documento del lado del servidor. Sin este filtro se podía guardar un
    // host cualquiera y convertir esta fila en un apuntador a un servidor
    // ajeno. Es defensa en profundidad: quien descarga ya no manda la
    // credencial fuera, pero tampoco tiene sentido almacenar esto.
    const { isAllowedBlobUrl } = await import("@/lib/blob-url");
    if (!isAllowedBlobUrl(url)) {
      return NextResponse.json(
        { error: "El archivo debe subirse desde esta aplicación." },
        { status: 400 }
      );
    }

    // Registrar un documento es adueñarse de su archivo: el portal de residentes y el asistente del reglamento lo leen después
    // con la credencial del servidor. Solo se acepta un blob que subió esta misma persona (ruta `subidas/<su id>/…`); si no,
    // bastaba conocer la URL de un archivo ajeno para colgarlo de la propia copropiedad.
    if (!blobPerteneceA(url, session.user.id)) {
      return NextResponse.json({ error: MENSAJE_BLOB_AJENO }, { status: 403 });
    }

    const doc = await db.propertyDocument.create({
      data: {
        propertyId,
        type,
        name,
        url,
        size: size || 0,
        mimeType: mimeType || null,
      },
    });

    await registrarEvento({
      userId: session.user.id,
      propertyId,
      modulo: "documentos",
      accion: "documento_cargado",
      resumen: `Documento cargado (${doc.type}): ${String(doc.name).slice(0, 120)}`,
      refType: "PropertyDocument",
      refId: doc.id,
    });

    return NextResponse.json(doc);
  } catch (error) {
    console.error("[api/properties/documents] POST error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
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

    if (process.env.DEMO_MODE === "true") {
      return NextResponse.json(
        { error: "El demo es de solo lectura. Crea tu cuenta para guardar cambios." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const docId = searchParams.get("docId");

    if (!docId) {
      return NextResponse.json({ error: "docId requerido" }, { status: 400 });
    }

    const property = await db.property.findFirst({
      where: { id: propertyId, userId: session.user.id },
    });
    if (!property) {
      return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
    }

    await db.propertyDocument.deleteMany({
      where: { id: docId, propertyId },
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/properties/documents] DELETE error:", error);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
