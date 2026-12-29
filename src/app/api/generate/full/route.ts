export const runtime = "nodejs";
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { after } from "next/server";
import { auth } from "@/lib/auth";

// Demo-mode imports (lightweight, no heavy native deps)
import {
  DEMO_USER,
  createGeneration,
  updateGeneration,
  getPropertyById,
  checkUsageLimitDemo,
  saveFileBuffers,
} from "@/lib/demo-store";
import { getMockInforme, getMockActa } from "@/lib/mock-ai";
import { generatePdfHtml } from "@/lib/documents/pdf-generator";
import { parseMarkdownToSlides } from "@/lib/documents/slide-parser";
import { STRATEGOS_SYSTEM_PROMPT, buildStrategosPrompt } from "@/lib/ai/strategos";
import { GRAMMATEUS_SYSTEM_PROMPT, buildGrammatusPrompt } from "@/lib/ai/grammateus";
import { blobRefToFile, runGeneration, type BlobFileRef } from "@/lib/generation/run";
import { MENSAJE_BLOB_AJENO, primerBlobAjeno } from "@/lib/blob-owner";
import { borrarBlobsPropios } from "@/lib/blob-owner-server";
import { CODIGO_LIMITE_DE_PLAN } from "@/lib/limite-de-plan";
import { esWordAntiguo, mensajeDeWordAntiguo } from "@/lib/parsers/lectura";

const IS_DEMO = process.env.DEMO_MODE === "true";

/** Máximo de audio (estimado por tamaño, 1 MB ≈ 1 minuto) que entra en UNA generación de documentos: 5 horas. */
const MAX_MINUTOS_DE_AUDIO_POR_GENERACION = 300;

/** Generaciones de documentos que una cuenta puede tener en curso a la vez. */
const MAX_GENERACIONES_EN_CURSO = 2;

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    if (IS_DEMO) {
      return handleDemo(req, session.user.id);
    }

    const user = session.user!;
    return handleProduction(req, {
      user: { id: user.id!, email: user.email, name: user.name, image: user.image },
    });
  } catch (error) {
    console.error("[generate/full] Unhandled error:", error);
    const msg = error instanceof Error ? error.message : "Error desconocido";
    return NextResponse.json(
      { error: `Error interno del servidor: ${msg}` },
      { status: 500 }
    );
  }
}

// ── DEMO MODE ────────────────────────────────────────────────────────────────
async function handleDemo(req: NextRequest, sessionUserId: string) {
  const body = await req.json();
  const propertyId = body.propertyId as string;
  const month = parseInt(String(body.month));
  const year = parseInt(String(body.year));
  const type = (body.type as string) || "custom";
  const { normalizeDocSelection, toDocFlags } = await import("@/lib/generation/doc-kind");
  const {
    includeInforme: demoIncludeInforme,
    includeActa: demoIncludeActa,
    includePptx: demoIncludePptx,
  } = toDocFlags(normalizeDocSelection(body));
  const additionalText = (body.additionalText as string | undefined) ?? null;
  const blobFiles: BlobFileRef[] = Array.isArray(body.blobFiles) ? body.blobFiles : [];
  // Los archivos solo pueden ser de quien hace la petición: ni se leen ni se cuentan los ajenos.
  if (primerBlobAjeno(blobFiles, sessionUserId)) {
    return NextResponse.json({ error: MENSAJE_BLOB_AJENO }, { status: 403 });
  }
  const files: File[] = [];
  for (const ref of blobFiles) {
    try {
      files.push(await blobRefToFile(ref, { userId: sessionUserId }));
    } catch (e) {
      console.error("[generate/full] Demo blob fetch failed:", e);
    }
  }

  if (!propertyId || !month || !year) {
    return NextResponse.json(
      { error: "Faltan campos: propertyId, month, year" },
      { status: 400 }
    );
  }

  const property = getPropertyById(propertyId, DEMO_USER.id);
  if (!property) {
    return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
  }

  const usageCheck = checkUsageLimitDemo(DEMO_USER.id);
  if (!usageCheck.allowed) {
    return NextResponse.json({ error: usageCheck.reason }, { status: 429 });
  }

  const generation = createGeneration({
    userId: DEMO_USER.id,
    propertyId,
    type,
    status: "processing",
    month,
    year,
    inputFiles: files.map((f) => ({ name: f.name, type: f.type })),
    inputText: additionalText,
    outputFiles: null,
    tokensUsed: 0,
    costUsd: 0,
    errorMessage: null,
    property,
  });

  try {
    const months = [
      "Enero","Febrero","Marzo","Abril","Mayo","Junio",
      "Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre",
    ];
    const period = `${months[month - 1]} ${year}`;

    const anthropicKey = process.env.ANTHROPIC_API_KEY;
    const hasRealAI = !!anthropicKey && !anthropicKey.includes("placeholder") && anthropicKey.length > 10;

    const needInforme = demoIncludeInforme || demoIncludePptx;
    let informeText = "";
    let actaText = "";
    let tokensUsed = 0;

    if (hasRealAI && (files.length > 0 || additionalText?.trim())) {
      const textParts: string[] = [];
      if (additionalText?.trim()) {
        textParts.push(`[Informacion del administrador]\n${additionalText}`);
      }
      for (const file of files) {
        try {
          if (file.type.startsWith("text/") || file.name.endsWith(".txt") || file.name.endsWith(".csv")) {
            textParts.push(`[Archivo: ${file.name}]\n${await file.text()}`);
          } else {
            const { consolidateFiles } = await import("@/lib/parsers");
            const parsed = await consolidateFiles([file]);
            textParts.push(parsed);
          }
        } catch {
          textParts.push(`[Archivo: ${file.name} — no se pudo procesar]`);
        }
      }

      const content = textParts.join("\n\n---\n\n");
      const { generateWithAssistant } = await import("@/lib/ai-client");

      if (needInforme) {
        const prompt = buildStrategosPrompt(property.name, month, year, content);
        const result = await generateWithAssistant(STRATEGOS_SYSTEM_PROMPT, prompt);
        informeText = result.text;
        tokensUsed += result.tokensUsed;
      }

      if (demoIncludeActa) {
        const prompt = buildGrammatusPrompt(property.name, month, year, content);
        const result = await generateWithAssistant(GRAMMATEUS_SYSTEM_PROMPT, prompt);
        actaText = result.text;
        tokensUsed += result.tokensUsed;
      }
    } else {
      informeText = needInforme ? getMockInforme(property.name, month, year) : "";
      actaText = demoIncludeActa ? getMockActa(property.name, month, year) : "";
      tokensUsed = 13840;
    }

    const informeHtml = informeText ? generatePdfHtml({
      title: "Informe de Gestion",
      propertyName: property.name,
      period,
      content: informeText,
      type: "informe",
    }) : undefined;

    const actaHtml = actaText ? generatePdfHtml({
      title: "Acta de Reunion",
      propertyName: property.name,
      period,
      content: actaText,
      type: "acta",
    }) : undefined;

    let pptxBuffer: Buffer | undefined;
    if (informeText && demoIncludePptx) {
      try {
        console.log(`[generate/full] Demo PPTX: informeText length = ${informeText.length}`);
        console.log(`[generate/full] Demo PPTX: first 300 chars:\n${informeText.substring(0, 300)}`);
        const slidesData = parseMarkdownToSlides(informeText, property.name, period);
        console.log(`[generate/full] Demo PPTX: parsed ${slidesData.slides.length} slides`);
        if (slidesData.slides.length > 0) {
          console.log(`[generate/full] Demo PPTX: slide titles: ${slidesData.slides.map(s => s.title).join(" | ")}`);
        }
        const { generatePptx } = await import("@/lib/documents/pptx-generator");
        pptxBuffer = await generatePptx(slidesData);
        console.log(`[generate/full] Demo PPTX: generated ${pptxBuffer.length} bytes`);
      } catch (e) {
        console.error("[generate/full] Demo PPTX generation error:", e instanceof Error ? e.stack : String(e));
      }
    } else {
      console.log("[generate/full] Demo PPTX: skipped — no informeText");
    }

    saveFileBuffers(generation.id, {
      informeHtml,
      actaHtml,
      presentacionPptx: pptxBuffer,
    });

    const fileParams = `?p=${encodeURIComponent(property.name)}&m=${month}&y=${year}`;
    const outputFiles: Record<string, string> = {};
    if (informeHtml) outputFiles.informeHtml = `/api/demo/files/${generation.id}/informe${fileParams}`;
    if (actaHtml) outputFiles.actaHtml = `/api/demo/files/${generation.id}/acta${fileParams}`;
    if (pptxBuffer) outputFiles.presentacionPptx = `/api/demo/files/${generation.id}/pptx${fileParams}`;

    // Analyze acta for missing legal requirements
    if (actaText && hasRealAI) {
      try {
        const { analyzeActaRequirements } = await import("@/lib/ai/acta-requirements");
        const requirements = await analyzeActaRequirements(actaText);
        outputFiles.actaRequirements = JSON.stringify(requirements);
      } catch (e) {
        console.error("[generate/full] Demo acta requirements analysis failed:", e);
      }
    }

    const costUsd = hasRealAI ? tokensUsed * 0.000015 : 0.19;

    updateGeneration(generation.id, {
      status: "completed",
      outputFiles,
      tokensUsed,
      costUsd,
      completedAt: new Date(),
    });

    return NextResponse.json({
      id: generation.id,
      status: "completed",
      outputFiles,
      tokensUsed,
      costUsd,
      month,
      year,
      type,
      property: { name: property.name },
      createdAt: generation.createdAt.toISOString(),
      completedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[generate/full] Demo generation error:", error);
    const msg = error instanceof Error ? error.message : "Error desconocido";
    updateGeneration(generation.id, { status: "failed", errorMessage: msg });
    return NextResponse.json({ error: `Error al generar: ${msg}` }, { status: 500 });
  }
}

// ── PRODUCTION MODE — background processing with after() ─────────────────────
async function handleProduction(req: NextRequest, session: { user: { id: string; email?: string | null; name?: string | null; image?: string | null } }) {
  // Step 1: Import DB
  let db: Awaited<typeof import("@/lib/db")>["db"];
  try {
    ({ db } = await import("@/lib/db"));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return NextResponse.json({ error: `Error DB: ${msg.slice(0, 200)}` }, { status: 500 });
  }

  // Step 2: Ensure user exists
  let dbUserId = session.user.id;
  try {
    if (session.user.email) {
      const existing = await db.user.findUnique({ where: { email: session.user.email }, select: { id: true } });
      if (existing) {
        dbUserId = existing.id;
      } else {
        const created = await db.user.create({
          data: { email: session.user.email, name: session.user.name, image: session.user.image },
          select: { id: true },
        });
        dbUserId = created.id;
      }
    }
  } catch (e) {
    console.error("[generate/full] User sync error:", e);
  }

  // Step 3: Parse JSON body with blob URL references
  let body: {
    propertyId?: string;
    month?: number | string;
    year?: number | string;
    type?: string;
    /** Canónico: "informe" | "acta". Los booleanos siguen aceptándose. */
    docKind?: string;
    includeInforme?: boolean;
    includeActa?: boolean;
    includePptx?: boolean;
    additionalText?: string | null;
    blobFiles?: BlobFileRef[];
    /** La generación fallida que se está reintentando: sus archivos ya estaban subidos. */
    reintentoDe?: unknown;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Cuerpo invalido. Se esperaba JSON con blobFiles." },
      { status: 400 }
    );
  }

  const propertyId = body.propertyId ?? "";
  const month = parseInt(String(body.month ?? ""));
  const year = parseInt(String(body.year ?? ""));
  const additionalText = body.additionalText ?? null;
  const type = body.type || "custom";
  // Informe y acta son excluyentes: normalizeDocSelection lo garantiza aunque
  // llegue una petición antigua pidiendo los dos.
  const { normalizeDocSelection, toDocFlags } = await import("@/lib/generation/doc-kind");
  const { includeInforme, includeActa, includePptx } = toDocFlags(normalizeDocSelection(body));
  const blobFiles: BlobFileRef[] = Array.isArray(body.blobFiles) ? body.blobFiles : [];

  if (!propertyId || !month || !year) {
    return NextResponse.json({ error: "Faltan campos requeridos" }, { status: 400 });
  }

  // Ids con los que se pudo subir un archivo: el token de subida usa el de la sesión; el resto de la ruta, el de la base de datos.
  const idsPropios = [...new Set([session.user.id, dbUserId])];

  // Enforce per-plan file caps (trial: 5 files/10 MB; paid: 20 files/25 MB).
  // The count is authoritative; the declared size is a best-effort early reject
  // on top of the hard 25 MB cap enforced by the upload token.
  // Si se rechaza aquí, los blobs ya subidos no sirven para nada: sin borrarlos
  // quedaban en el store para siempre (facturados) porque el `cleanupInputs`
  // solo corre al terminar bien una generación.
  // Los de una generación que se reintenta se conservan: si ahora no hay cupo, la persona vuelve a intentarlo mañana con ellos.
  const deAntes = new Set<string>();
  if (typeof body.reintentoDe === "string" && blobFiles.length > 0) {
    const anterior = await db.generation
      .findFirst({ where: { id: body.reintentoDe, userId: dbUserId }, select: { inputFiles: true } })
      .catch(() => null);
    for (const f of Array.isArray(anterior?.inputFiles) ? anterior.inputFiles : []) {
      const url = (f as { url?: unknown } | null)?.url;
      if (typeof url === "string") deAntes.add(url);
    }
  }
  const discardBlobs = async () => {
    if (blobFiles.length === 0) return;
    // Las URLs las manda el cliente: solo se borran las que son de esta persona (ruta `subidas/<su id>/…`) y que no están
    // registradas como documento de una copropiedad (si no, bastaría pegar la URL de un archivo ajeno para borrarlo).
    await borrarBlobsPropios(blobFiles.map((f) => f?.url).filter((u) => !deAntes.has(u)), idsPropios, { etiqueta: "generate/full" });
  };

  // Todo archivo debe ser de quien hace la petición. Se comprueba antes que cualquier límite y antes de leer nada: sin esto, quien
  // conociera la URL de un archivo ajeno podía dárselo a la IA como insumo. Los propios que venían en la misma petición se descartan.
  if (primerBlobAjeno(blobFiles, idsPropios)) {
    await discardBlobs();
    return NextResponse.json({ error: MENSAJE_BLOB_AJENO }, { status: 403 });
  }

  // Un .doc no lo abre ningún lector: antes se aceptaba y el documento salía sin él.
  const antiguo = blobFiles.find((f) => esWordAntiguo(String(f?.name ?? "")));
  if (antiguo) {
    await discardBlobs();
    return NextResponse.json({ error: mensajeDeWordAntiguo(antiguo.name) }, { status: 400 });
  }

  try {
    const { getGenerationFileLimits } = await import("@/lib/usage");
    const fileLimits = await getGenerationFileLimits(dbUserId);
    if (blobFiles.length > fileLimits.maxFiles) {
      await discardBlobs();
      return NextResponse.json(
        { error: `Tu plan permite hasta ${fileLimits.maxFiles} archivos por generación.`, code: CODIGO_LIMITE_DE_PLAN },
        { status: 400 }
      );
    }
    // El tope depende del TIPO: una grabación de asamblea necesita mucho más
    // que un PDF. Se comparte con el token de subida y con la pantalla, para
    // que los tres digan lo mismo.
    const { limiteBytesPara, limiteMbPara, esAudio } = await import("@/lib/upload-limits");
    const oversized = blobFiles.find((f) => f.size > limiteBytesPara(f.name));
    if (oversized) {
      await discardBlobs();
      const tope = limiteMbPara(oversized.name);
      return NextResponse.json(
        {
          error: esAudio(oversized.name)
            ? `La grabación "${oversized.name}" supera el límite de ${tope} MB. Súbela partida en dos archivos.`
            : `El archivo "${oversized.name}" supera el límite de ${tope} MB.`,
        },
        { status: 400 }
      );
    }
  } catch (e) {
    console.error("[generate/full] file-limit check failed:", e);
  }

  // Freno a las ráfagas: la generación llama a IA de pago. Va antes de cualquier trabajo pesado.
  try {
    const { rateLimit } = await import("@/lib/rate-limit");
    const rl = await rateLimit(`generate:${dbUserId}`, { max: 3, windowMs: 60_000 });
    if (!rl.allowed) {
      await discardBlobs();
      return NextResponse.json({ error: "Estás generando muy seguido. Espera un minuto e intenta de nuevo." }, { status: 429 });
    }
  } catch (e) {
    console.error("[generate/full] rate limit failed:", e);
  }

  // Audio: el cupo mensual de minutos se comparte con el chat. Se estima por tamaño (1 MB ≈ 1 minuto), como en el chat.
  try {
    const { esAudio: esAudioArchivo } = await import("@/lib/upload-limits");
    const audios = blobFiles.filter((f) => esAudioArchivo(f.name));
    if (audios.length > 0) {
      const { cupoDeAudioMensual } = await import("@/lib/uso-chat-servidor");
      const minutos = Math.max(1, Math.ceil(audios.reduce((s, f) => s + f.size, 0) / (1024 * 1024)));
      // Techo por generación, para todas las cuentas: unas 5 horas de audio (≈ US$1,8). Las asambleas más largas se graban en Reuniones.
      if (minutos > MAX_MINUTOS_DE_AUDIO_POR_GENERACION) {
        await discardBlobs();
        return NextResponse.json(
          { error: `Los audios de una generación suman unas ${Math.round(minutos / 60)} horas y el máximo es ${MAX_MINUTOS_DE_AUDIO_POR_GENERACION / 60} h. Para reuniones largas usa Reuniones, o sube el audio por partes.` },
          { status: 400 }
        );
      }
      const cupo = await cupoDeAudioMensual(dbUserId, minutos);
      if (cupo.bloqueado) {
        await discardBlobs();
        return NextResponse.json({ error: cupo.mensaje, code: CODIGO_LIMITE_DE_PLAN }, { status: 429 });
      }
    }
  } catch (e) {
    console.error("[generate/full] audio quota check failed:", e);
  }

  // Step 4: Find property (antes de reservar cupo: una propiedad ajena no debe consumir nada)
  const property = await db.property.findFirst({ where: { id: propertyId, userId: dbUserId } });
  if (!property) {
    await discardBlobs();
    return NextResponse.json({ error: "Propiedad no encontrada" }, { status: 404 });
  }

  // Step 5: Comprobar el cupo y crear la generación como UNA sola operación por usuario. Antes se contaba y luego se creaba sin
  // ningún candado, así que una ráfaga de peticiones en paralelo leía todas el mismo conteo y superaba el tope diario/mensual/de
  // prueba. Aquí se toma un candado de asesoría de Postgres por usuario (se libera al terminar la transacción): la siguiente
  // petición solo cuenta cuando la fila de la anterior ya está confirmada.
  type Reserva =
    | { ok: true; generationId: string }
    | { ok: false; status: number; body: Record<string, unknown> };
  let reserva: Reserva;
  try {
    const { checkUsageLimits, STUCK_MS } = await import("@/lib/usage");
    reserva = await db.$transaction(
      async (tx): Promise<Reserva> => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`generate:${dbUserId}`}))`;

        const usageCheck = await checkUsageLimits(dbUserId, tx);
        if (!usageCheck.allowed) {
          return {
            ok: false,
            status: 429,
            body: { error: usageCheck.reason, code: CODIGO_LIMITE_DE_PLAN, dailyUsed: usageCheck.dailyUsed, monthlyUsed: usageCheck.monthlyUsed },
          };
        }

        // Tope de generaciones en curso a la vez (los lotes y las reuniones tienen su propio flujo). Solo cuentan las de menos de
        // STUCK_MS: checkUsageLimits reapa las colgadas, pero devuelve antes de hacerlo para las cuentas beta/grandfathered, y una
        // fila muerta (la función murió) las bloquearía para siempre. Es exactamente la regla con que failStuckGenerations da por
        // muerta una suelta (createdAt < ahora-15 min), así que contar y reapar no se desvían, y es solo lectura (sin otra escritura).
        const enCurso = await tx.generation.count({
          where: {
            userId: dbUserId,
            status: "processing",
            batchId: null,
            meetingId: null,
            createdAt: { gte: new Date(Date.now() - STUCK_MS) },
          },
        });
        if (enCurso >= MAX_GENERACIONES_EN_CURSO) {
          return {
            ok: false,
            status: 429,
            body: { error: "Ya tienes generaciones en curso. Espera a que terminen para pedir otra." },
          };
        }

        const creada = await tx.generation.create({
          data: {
            userId: dbUserId,
            propertyId,
            type,
            status: "processing",
            month,
            year,
            inputFiles: blobFiles.map((f) => ({ name: f.name, type: f.type, size: f.size, url: f.url })),
            inputText: additionalText,
            // Se guarda desde ya que se pidió la presentación: si la generación falla, el reintento la vuelve a marcar.
            ...(includePptx ? { outputFiles: { pptxRequested: "1" } } : {}),
          },
        });
        return { ok: true, generationId: creada.id };
      },
      { timeout: 20_000, maxWait: 15_000 }
    );
  } catch (e) {
    // Sin poder reservar el cupo no se genera nada (antes un fallo aquí dejaba pasar sin límite).
    console.error("[generate/full] Usage reservation failed:", e);
    await discardBlobs();
    return NextResponse.json({ error: "No pudimos verificar tu cupo. Intenta de nuevo en un momento." }, { status: 503 });
  }
  if (!reserva.ok) {
    await discardBlobs();
    return NextResponse.json(reserva.body, { status: reserva.status });
  }
  const generation = { id: reserva.generationId };

  // ═══ RESPOND IMMEDIATELY — the heavy AI work runs in the background via
  // the shared runGeneration worker (also used by the enterprise batch cron).
  after(() =>
    runGeneration({
      generationId: generation.id,
      userId: dbUserId,
      propertyName: property.name,
      month,
      year,
      blobFiles,
      additionalText,
      includeInforme,
      includeActa,
      includePptx,
      cleanupInputs: true,
      idsDeSubida: idsPropios,
    })
  );

  // Return immediately with the generation ID — client will poll for status
  return NextResponse.json({
    id: generation.id,
    status: "processing",
    month,
    year,
    type,
    property: { name: property.name },
  });
}
