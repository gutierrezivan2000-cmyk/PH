import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getGenerationById, DEMO_USER } from "@/lib/demo-store";

const IS_DEMO = process.env.DEMO_MODE === "true";

/** Convert raw blob URLs stored in DB to proxy download URLs */
function toProxyUrls(generationId: string, outputFiles: Record<string, string> | null | undefined): Record<string, string> | null {
  if (!outputFiles) return null;
  const proxy: Record<string, string> = {};
  if (outputFiles.informeHtml) proxy.informeHtml = `/api/download/${generationId}/informe`;
  if (outputFiles.actaHtml) proxy.actaHtml = `/api/download/${generationId}/acta`;
  if (outputFiles.presentacionPptx) proxy.presentacionPptx = `/api/download/${generationId}/pptx`;
  if (outputFiles.transcripcion) proxy.transcripcion = `/api/download/${generationId}/transcripcion`;
  if (outputFiles.informeMarkdown) proxy.informeMarkdown = "available";
  if (outputFiles.actaMarkdown) proxy.actaMarkdown = "available";
  if (outputFiles.actaRequirements) proxy.actaRequirements = outputFiles.actaRequirements;
  if (outputFiles.pptxRequested) proxy.pptxRequested = outputFiles.pptxRequested;
  if (outputFiles.archivosNoLeidos) proxy.archivosNoLeidos = outputFiles.archivosNoLeidos;
  return Object.keys(proxy).length > 0 ? proxy : null;
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { jobId } = await params;

  if (IS_DEMO) {
    const generation = getGenerationById(jobId, DEMO_USER.id);
    if (!generation) {
      return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    }
    return NextResponse.json(generation);
  }

  try {
    const { db } = await import("@/lib/db");
    let generation = await db.generation.findFirst({
      where: { id: jobId, userId: session.user.id },
      include: { property: true },
    });

    if (!generation) {
      return NextResponse.json({ error: "No encontrado" }, { status: 404 });
    }

    // Watchdog: if the background work died, the row would poll "processing"
    // forever. Past 15 min, mark it failed so the UI stops and it no longer
    // pretends to be in flight (checkUsageLimits already excludes it from quota).
    const STUCK_MS = 15 * 60 * 1000;
    // Un acta de una reunión corre por la cola (varias tareas, con reintentos): se mide por actividad, no por creación.
    const { STUCK_REUNION_MS } = await import("@/lib/usage");
    // Una fila de lote en cola (pending) espera su turno: el cron la va drenando y un lote de 50 tarda ~25 min, así que NO se
    // cancela por antigüedad. Una en proceso se mide por actividad, como en failStuckGenerations.
    const ahora = Date.now();
    const colgada = generation.meetingId
      ? ahora - new Date(generation.updatedAt).getTime() > STUCK_REUNION_MS
      : generation.batchId
        ? generation.status === "processing" && ahora - new Date(generation.updatedAt).getTime() > STUCK_MS
        : ahora - new Date(generation.createdAt).getTime() > STUCK_MS;
    if ((generation.status === "processing" || generation.status === "pending") && colgada) {
      try {
        // Guard on status in the WHERE so a result written in the meantime is
        // never clobbered (updateMany won't touch an already-"completed" row).
        const res = await db.generation.updateMany({
          where: { id: generation.id, status: { in: ["processing", "pending"] } },
          data: {
            status: "failed",
            errorMessage: "La generación excedió el tiempo máximo y se canceló. Intenta de nuevo.",
          },
        });
        if (res.count > 0) {
          const refreshed = await db.generation.findFirst({
            where: { id: generation.id, userId: session.user.id },
            include: { property: true },
          });
          if (refreshed) generation = refreshed;
        }
      } catch { /* ignore — next poll retries */ }
    }

    // Replace raw blob URLs with proxy download URLs
    return NextResponse.json({
      ...generation,
      progress: generation.progress ?? 0,
      outputFiles: toProxyUrls(generation.id, generation.outputFiles as Record<string, string> | null),
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: `Error de base de datos: ${msg.slice(0, 200)}` }, { status: 500 });
  }
}
