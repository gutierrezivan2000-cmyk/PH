export const runtime = "nodejs";
// 300s: la corrección reescribe el documento ENTERO (hasta 16k tokens de
// salida por documento), y con dos documentos en paralelo 120s se quedaba
// corto: la plataforma mataba la función y el navegador mostraba un fallo de
// red genérico.
export const maxDuration = 300;

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { TIPOS } from "@/lib/consumo/funciones";
import { conConsumo, registrarConsumo } from "@/lib/consumo/registrar";
import { tokensDeAnthropic } from "@/lib/consumo/uso";
import { configDeFuncion, esErrorDeEsfuerzo, parametroDeEsfuerzo } from "@/lib/ia/modelos";
import { generatePdfHtml } from "@/lib/documents/pdf-generator";
import { rateLimit } from "@/lib/rate-limit";
import { MENSAJE_BLOB_AJENO, primerBlobAjeno } from "@/lib/blob-owner";
import { leerMarca } from "@/lib/documents/marca";
import { fechaDelActa } from "@/lib/meetings/acta";
import { blobRefToFile } from "@/lib/generation/run";
import { CODIGO_LIMITE_DE_PLAN } from "@/lib/limite-de-plan";
import { REGLA_DE_MARCADORES, carasDelActa, pendientesGuardadosTrasCorregir, textoParaCorregir } from "@/lib/meetings/acta-corregida";
import { motivoDeNoLectura, sinContenidoLegible, type ArchivoNoLeido } from "@/lib/parsers/lectura";

const IS_DEMO = process.env.DEMO_MODE === "true";

// Topes de contexto. No existía ninguno: `doc.content` entero + el parseo de
// hasta 10 archivos entraban crudos al prompt. Un PDF de 25 MB rinde ~1,6 M de
// caracteres y reventaba la ventana del modelo con un 500 "Error al corregir".
//
// Los adjuntos SÍ se pueden recortar (son contexto de apoyo), pero el DOCUMENTO
// no: como la respuesta del modelo sustituye al documento guardado, mandarlo
// recortado equivaldría a borrar su segunda mitad para siempre. Por eso el
// documento se rechaza con un mensaje claro en vez de truncarse.
const MAX_EXTRA_CHARS = 60_000;
// ~16.384 tokens de salida ≈ 65.000 caracteres. Por encima de esto el modelo
// no alcanza a devolver el documento completo.
const MAX_DOC_CHARS = 55_000;
// La instrucción de una corrección es una frase o un párrafo. Sin tope, una sola podía pasar de 100.000 tokens (el tramo que cuesta
// 5 veces más) en cada una de las dos llamadas en paralelo.
const MAX_INSTRUCCION_CHARS = 4_000;
// 12 correcciones por hora por persona, y 10 por documento (cada una son dos llamadas: informe y acta). Es más de lo que se corrige de
// verdad un documento; frena los bucles y las ráfagas.
const MAX_CORRECCIONES_POR_HORA = 12;
const MAX_LLAMADAS_POR_DOCUMENTO = 20;

const REFINE_SYSTEM_PROMPT = `Eres un asistente de edicion de documentos de Propiedad Horizontal. Tu tarea es corregir o complementar un documento existente segun las instrucciones del usuario.

REGLAS:
1. Manten el formato, estructura y estilo del documento original.
2. Solo modifica, agrega o elimina lo que el usuario pide. No cambies el resto.
3. Si la instruccion NO aplica a este tipo de documento, devuelve el documento exactamente como esta, sin ningun cambio.
4. Si el usuario pide agregar informacion, integrala naturalmente en la seccion correspondiente.
5. Si el usuario pide corregir algo, hazlo puntualmente sin alterar el resto.
6. Manten el tono profesional y formal del documento original.
7. Responde SOLO con el documento corregido completo en Markdown. Sin explicaciones.
8. NUNCA inventes datos que el usuario no haya proporcionado en su instruccion.`;

interface DocToRefine {
  type: "informe" | "acta";
  content: string;
  sourceType: "markdown" | "html";
  /** El acta de una reunión: su texto lleva los marcadores que enlazan cada parte con el audio. */
  conMarcadores?: boolean;
}

/** «15 de septiembre de 2026»; null si la reunión ya no existe. */
async function fechaDeLaReunion(meetingId: string, userId: string): Promise<string | null> {
  try {
    const { db } = await import("@/lib/db");
    const m = await db.meeting.findFirst({ where: { id: meetingId, userId }, select: { date: true } });
    return m ? fechaDelActa(m.date) : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    const body = await req.json();
    const { generationId, instruction } = body;
    const blobFiles: { url: string; name: string; type: string; size: number }[] = Array.isArray(body.blobFiles) ? body.blobFiles : [];

    if (!generationId || !instruction?.trim()) {
      return NextResponse.json({ error: "generationId e instruccion requeridos" }, { status: 400 });
    }
    if (typeof instruction !== "string" || instruction.length > MAX_INSTRUCCION_CHARS) {
      return NextResponse.json(
        { error: `La instrucción es muy larga (máximo ${MAX_INSTRUCCION_CHARS.toLocaleString("es-CO")} caracteres). Resúmela, o sube el material como archivo adjunto.` },
        { status: 400 }
      );
    }

    // Gate on active plan/trial (refine calls the paid AI too).
    if (!IS_DEMO) {
      const { checkSubscriptionAccess } = await import("@/lib/usage");
      const access = await checkSubscriptionAccess(session.user.id);
      if (!access.allowed) {
        return NextResponse.json(
          { error: access.reason, code: "subscription_required" },
          { status: 403 }
        );
      }
    }

    if (blobFiles.length > 10) {
      return NextResponse.json({ error: "Máximo 10 archivos por corrección." }, { status: 400 });
    }

    // Los adjuntos los manda el navegador y se leen con la credencial del servidor y se pasan a la IA: solo valen los que
    // subió esta misma persona (ruta `subidas/<su id>/…`). Antes bastaba conocer la URL de un archivo ajeno.
    if (primerBlobAjeno(blobFiles, session.user.id)) {
      return NextResponse.json({ error: MENSAJE_BLOB_AJENO }, { status: 403 });
    }

    if (!IS_DEMO) {
      const ritmo = await rateLimit(`refine:${session.user.id}`, { max: MAX_CORRECCIONES_POR_HORA, windowMs: 3_600_000 });
      if (!ritmo.allowed) {
        return NextResponse.json({ error: "Has pedido muchas correcciones seguidas. Intenta de nuevo en un rato." }, { status: 429 });
      }
      try {
        const { db } = await import("@/lib/db");
        const llamadas = await db.usageRecord.count({
          where: { userId: session.user.id, type: TIPOS.correccion, refType: "generacion", refId: generationId },
        });
        if (llamadas >= MAX_LLAMADAS_POR_DOCUMENTO) {
          return NextResponse.json(
            { error: "Este documento ya se corrigió 10 veces. Descárgalo y edita lo que falte, o genera uno nuevo." },
            { status: 429 }
          );
        }
      } catch (e) {
        console.error("[generate/refine] no se pudieron contar las correcciones; se deja pasar", e);
      }
    }

    let outputFiles: Record<string, string> | null = null;
    let propertyName = "";
    let month = 0;
    let year = 0;
    let meetingId: string | null = null;

    if (IS_DEMO) {
      const { getGenerationById, DEMO_USER } = await import("@/lib/demo-store");
      const gen = getGenerationById(generationId, DEMO_USER.id);
      if (!gen) return NextResponse.json({ error: "Generacion no encontrada" }, { status: 404 });
      outputFiles = gen.outputFiles as Record<string, string> | null;
      propertyName = (gen.property as { name: string })?.name || "Propiedad";
      month = gen.month;
      year = gen.year;
    } else {
      const { db } = await import("@/lib/db");
      const gen = await db.generation.findFirst({
        where: { id: generationId, userId: session.user.id },
        include: { property: true },
      });
      if (!gen) return NextResponse.json({ error: "Generacion no encontrada" }, { status: 404 });
      outputFiles = gen.outputFiles as Record<string, string> | null;
      propertyName = gen.property.name;
      month = gen.month;
      year = gen.year;
      meetingId = gen.meetingId ?? null;
    }

    // Los adjuntos se leen DESPUÉS de comprobar que la generación existe: leerlos cuesta (audios, fotos).
    let additionalContent = "";
    const noLeidos: ArchivoNoLeido[] = [];
    if (blobFiles.length > 0) {
      const fileParts: string[] = [];
      for (const ref of blobFiles) {
        try {
          const file = await blobRefToFile(ref, { userId: session.user.id });
          let texto: string;
          if (file.type.startsWith("text/") || file.name.endsWith(".txt") || file.name.endsWith(".csv")) {
            texto = `[Archivo adicional: ${file.name}]\n${await file.text()}`;
          } else {
            const { consolidateFiles } = await import("@/lib/parsers");
            texto = await conConsumo({ userId: session.user.id, ref: { tipo: "generacion", id: generationId } }, () => consolidateFiles([file]));
          }
          if (sinContenidoLegible(texto)) noLeidos.push({ nombre: ref.name, motivo: motivoDeNoLectura(ref.name, texto) });
          else fileParts.push(texto);
        } catch (e) {
          // Sin minutos de audio no se corrige con la mitad del material: se dice el motivo y no se cobra nada.
          if (e instanceof Error && e.name === "CupoDeAudioAgotado") {
            return NextResponse.json({ error: e.message, code: CODIGO_LIMITE_DE_PLAN }, { status: 429 });
          }
          console.error(`[generate/refine] Failed to parse ${ref.name}:`, e);
          noLeidos.push({ nombre: ref.name, motivo: "no pudimos abrirlo" });
        }
      }
      // Antes un adjunto ilegible se saltaba en silencio y la respuesta decía «actualizado exitosamente».
      if (fileParts.length === 0) {
        return NextResponse.json(
          { error: `No pudimos leer ${noLeidos.map((f) => `«${f.nombre}» (${f.motivo})`).join(", ")}. No cambiamos el documento.`, noLeidos },
          { status: 422 }
        );
      }
      additionalContent = "\n\nINFORMACION ADICIONAL DE ARCHIVOS SUBIDOS:\n---\n" + fileParts.join("\n\n---\n\n");
      if (additionalContent.length > MAX_EXTRA_CHARS) {
        additionalContent =
          additionalContent.slice(0, MAX_EXTRA_CHARS) +
          "\n\n[Adjuntos recortados por tamaño: no cabía todo el contenido]";
      }
    }

    const { get } = await import("@vercel/blob");

    // Collect all existing documents to correct
    const docs: DocToRefine[] = [];

    // Informe — prefer markdown, fall back to HTML
    if (outputFiles?.informeMarkdown || outputFiles?.informeHtml) {
      let content = "";
      let sourceType: "markdown" | "html" = "html";
      if (outputFiles.informeMarkdown) {
        const blob = await get(outputFiles.informeMarkdown, { access: "private" }).catch(() => null);
        if (blob) {
          content = await new Response(blob.stream).text();
          sourceType = "markdown";
        }
      }
      if (!content && outputFiles.informeHtml) {
        const blob = await get(outputFiles.informeHtml, { access: "private" }).catch(() => null);
        if (blob) {
          content = await new Response(blob.stream).text();
          sourceType = "html";
        }
      }
      if (content) docs.push({ type: "informe", content, sourceType });
    }

    // Acta — prefer markdown, fall back to HTML
    if (outputFiles?.actaMarkdown || outputFiles?.actaHtml) {
      let content = "";
      let sourceType: "markdown" | "html" = "html";
      let conMarcadores = false;
      // El acta de una reunión se corrige sobre la versión que lleva los minutos: de ella sale la que se exporta (acta-corregida.ts).
      if (outputFiles.actaReferencias) {
        const blob = await get(outputFiles.actaReferencias, { access: "private" }).catch(() => null);
        const texto = blob ? textoParaCorregir(await new Response(blob.stream).text()) : "";
        if (texto.trim() && texto.length <= MAX_DOC_CHARS) {
          content = texto;
          sourceType = "markdown";
          conMarcadores = true;
        }
      }
      if (!content && outputFiles.actaMarkdown) {
        const blob = await get(outputFiles.actaMarkdown, { access: "private" }).catch(() => null);
        if (blob) {
          content = await new Response(blob.stream).text();
          sourceType = "markdown";
        }
      }
      if (!content && outputFiles.actaHtml) {
        const blob = await get(outputFiles.actaHtml, { access: "private" }).catch(() => null);
        if (blob) {
          content = await new Response(blob.stream).text();
          sourceType = "html";
        }
      }
      if (content) docs.push({ type: "acta", content, sourceType, conMarcadores });
    }

    if (docs.length === 0) {
      return NextResponse.json({ error: "No se encontraron documentos para corregir" }, { status: 404 });
    }

    // Documentos demasiado largos para reescribirse de una pasada: se apartan
    // ANTES de gastar la llamada, con nombre y motivo.
    const tooLong = docs.filter((d) => d.content.length > MAX_DOC_CHARS);
    const refinable = docs.filter((d) => d.content.length <= MAX_DOC_CHARS);
    if (refinable.length === 0) {
      return NextResponse.json(
        {
          error:
            "El documento es demasiado extenso para corregirlo automáticamente. " +
            "Descárgalo, edita el punto que necesitas y vuelve a subirlo, o genera el documento por periodos más cortos.",
        },
        { status: 400 }
      );
    }

    // Correct all documents in parallel
    const { default: Anthropic } = await import("@anthropic-ai/sdk");
    const client = new Anthropic({
      apiKey: process.env.ANTHROPIC_API_KEY,
      // INVARIANTE (ver ai-client): con maxRetries 1 son DOS intentos,
      // 120s x 2 = 240s < maxDuration 300.
      timeout: 120_000,
      maxRetries: 1,
    });

    const results = await Promise.all(refinable.map(async (doc) => {
      const docLabel = doc.type === "informe" ? "Informe de Gestion" : "Acta Legal";
      const userPrompt = `DOCUMENTO ORIGINAL (${doc.sourceType === "markdown" ? "Markdown" : "HTML"}, tipo: ${docLabel}):\n---\n${doc.content}\n---\n\nINSTRUCCION DEL USUARIO:\n${instruction}${additionalContent}\n\nSi la instruccion o la informacion adicional aplica a este documento (${docLabel}), integra los cambios solicitados. Si NO aplica a este tipo de documento, devuelve el documento exactamente como esta.\n\nDevuelve el documento COMPLETO en formato Markdown.${doc.conMarcadores ? ` ${REGLA_DE_MARCADORES}` : ""}`;

      const config = configDeFuncion(TIPOS.correccion);
      const peticion = {
        model: config.modelo,
        max_tokens: 20_000, // el pensamiento de los modelos 5 comparte este tope con el documento
        system: REFINE_SYSTEM_PROMPT,
        messages: [{ role: "user" as const, content: userPrompt }],
      };
      let response;
      try {
        response = await client.messages.create({ ...peticion, ...parametroDeEsfuerzo(config.modelo, config.esfuerzo) });
      } catch (e) {
        if (!esErrorDeEsfuerzo(e)) throw e;
        response = await client.messages.create(peticion);
      }

      const text = response.content
        .filter((b) => b.type === "text")
        .map((b) => b.text)
        .join("\n");

      const tokens = (response.usage?.input_tokens ?? 0) + (response.usage?.output_tokens ?? 0);
      // Cada llamada se paga aunque su resultado se descarte (cortada): se registra siempre.
      const uso = tokensDeAnthropic(response, config.modelo);
      await registrarConsumo({
        tipo: TIPOS.correccion, proveedor: "anthropic", modelo: uso.modelo, tokens: uso.tokens,
        userId: session.user.id, ref: { tipo: "generacion", id: generationId },
      });
      // Si la respuesta se cortó por `max_tokens`, el documento vuelve a medias.
      // Guardarlo sustituiría el documento bueno por uno mutilado, así que se
      // descarta y se le dice al usuario.
      const cut = response.stop_reason === "max_tokens";
      return { type: doc.type, text, tokens, cut, conMarcadores: doc.conMarcadores === true };
    }));

    const cutDocs = results.filter((r) => r.cut).map((r) => r.type);

    // Build period string
    const monthNames = [
      "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
      "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
    ];
    const period = `${monthNames[month - 1]} ${year}`;
    // El acta de una reunión lleva su fecha completa, no el mes: la corrección no la cambia.
    const periodoDelActa = meetingId ? ((await fechaDeLaReunion(meetingId, session.user.id)) ?? period) : period;
    // La misma marca con que se generó: sin ella, la versión corregida perdía el nombre, el logo y el color de la empresa.
    const marca = IS_DEMO ? null : await leerMarca(session.user.id);

    // Generate HTML and upload all corrected documents
    const { put } = await import("@vercel/blob");
    const newUrls: Record<string, string> = { ...outputFiles };
    const uploads: Promise<void>[] = [];
    let totalTokens = 0;
    const updatedDocs: string[] = [];

    for (const result of results) {
      if (!result.text.trim() || result.cut) continue;
      totalTokens += result.tokens;
      updatedDocs.push(result.type);

      const caras = result.type === "acta" && result.conMarcadores ? carasDelActa(result.text) : null;
      const contenido = caras?.limpia ?? result.text;
      const html = generatePdfHtml({
        title: result.type === "acta" ? "Acta de Reunion" : "Informe de Gestion",
        propertyName,
        period: result.type === "acta" ? periodoDelActa : period,
        content: contenido,
        type: result.type,
        ...(marca ?? {}),
      });

      const blobKey = result.type === "acta" ? "actaHtml" : "informeHtml";
      uploads.push(
        put(`generations/${generationId}/${result.type}.html`, html, { access: "private", contentType: "text/html", addRandomSuffix: true })
          .then((blob) => { newUrls[blobKey] = blob.url; })
      );

      // Save updated markdown
      const mdKey = result.type === "acta" ? "actaMarkdown" : "informeMarkdown";
      uploads.push(
        put(`generations/${generationId}/${result.type}.md`, contenido, { access: "private", contentType: "text/markdown", addRandomSuffix: true })
          .then((blob) => { newUrls[mdKey] = blob.url; })
      );

      // Lo que lee la pestaña «Acta» de Reuniones: sin actualizarlo, allí seguía el texto viejo con los pendientes viejos.
      if (result.type === "acta" && outputFiles?.actaReferencias) {
        newUrls.actaPendientes = pendientesGuardadosTrasCorregir(outputFiles.actaPendientes, result.text);
        if (caras) {
          uploads.push(
            put(`generations/${generationId}/acta-referencias.md`, caras.conMarcadores, { access: "private", contentType: "text/markdown", addRandomSuffix: true })
              .then((blob) => { newUrls.actaReferencias = blob.url; })
          );
        } else {
          delete newUrls.actaReferencias; // sin minutos: Reuniones muestra el documento corregido (acta-estado.ts)
        }
      }
    }

    // Delete stale PPTX if informe was corrected — it will auto-regenerate
    if (updatedDocs.includes("informe")) {
      // La pantalla la vuelve a armar si se había pedido; las de antes de guardar esa marca se perdían aquí.
      if (newUrls.presentacionPptx) newUrls.pptxRequested = "1";
      delete newUrls.presentacionPptx;
    }

    await Promise.all(uploads);

    // Re-analyze acta requirements if acta was corrected.
    // `!cut` es imprescindible: un acta cortada no se guarda, así que analizar
    // su texto a medias dejaba los requisitos legales describiendo un documento
    // que no existe, y contradiciendo al acta que sigue almacenada.
    const actaResult = results.find((r) => r.type === "acta" && !r.cut);
    if (actaResult?.text.trim()) {
      try {
        const { analyzeActaRequirements } = await import("@/lib/ai/acta-requirements");
        const requirements = await conConsumo({ userId: session.user.id, ref: { tipo: "generacion", id: generationId } }, () =>
          analyzeActaRequirements(actaResult.conMarcadores ? carasDelActa(actaResult.text).limpia : actaResult.text),
        );
        newUrls.actaRequirements = JSON.stringify(requirements);
      } catch (e) {
        console.error("[generate/refine] Acta requirements analysis failed:", e);
      }
    }

    // Update DB + record usage
    if (!IS_DEMO) {
      const { db } = await import("@/lib/db");
      await db.generation.update({
        where: { id: generationId },
        data: { outputFiles: newUrls },
      });

    }

    const skipped = [
      ...noLeidos.map((f) => `No pudimos leer «${f.nombre}» (${f.motivo}), así que no se tuvo en cuenta`),
      ...tooLong.map((d) => `${d.type === "acta" ? "El acta" : "El informe"} es demasiado extenso para corregirlo automáticamente`),
      ...cutDocs.map((t) => `La corrección ${t === "acta" ? "del acta" : "del informe"} no cupo completa y se descartó para no dañar el documento original`),
    ];

    if (updatedDocs.length === 0) {
      return NextResponse.json(
        { error: skipped.join(". ") + ". Descárgalo, edítalo a mano y vuelve a subirlo." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      success: true,
      documentsUpdated: updatedDocs,
      tokensUsed: totalTokens,
      warning: skipped.length > 0 ? skipped.join(". ") + "." : undefined,
    });
  } catch (e) {
    console.error("[generate/refine] Error:", e);
    const msg = e instanceof Error ? e.message : "Error desconocido";
    return NextResponse.json({ error: `Error al corregir: ${msg}` }, { status: 500 });
  }
}
