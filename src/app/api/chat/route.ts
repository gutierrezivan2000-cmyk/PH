export const runtime = "nodejs";
export const maxDuration = 30;

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { TIPOS } from "@/lib/consumo/funciones";
import { registrarConsumo } from "@/lib/consumo/registrar";
import { tokensDeOpenAI } from "@/lib/consumo/uso";
import { rateLimit } from "@/lib/rate-limit";
import { comoHablarConAlguien, limpiarRespuesta, promptDeSoporte, whatsappDeSoporte } from "@/lib/soporte/prompt";
import { MAX_CARACTERES_DE_SOPORTE } from "@/lib/soporte/limites";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatRequestBody {
  message: string;
  history?: ChatMessage[];
}

export async function POST(req: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "No autorizado" }, { status: 401 });
    }

    // Una persona de verdad escribe pocas veces por hora: 12 por hora y 40 al día cubren cualquier consulta de soporte.
    if (process.env.DEMO_MODE !== "true") {
      const [porHora, porDia] = await Promise.all([
        rateLimit(`soporte:h:${session.user.id}`, { max: 12, windowMs: 3_600_000 }),
        rateLimit(`soporte:d:${session.user.id}`, { max: 40, windowMs: 24 * 3_600_000 }),
      ]);
      if (!porHora.allowed || !porDia.allowed) {
        return NextResponse.json({ error: `Has hecho muchas consultas seguidas. Intenta de nuevo en un rato. ${comoHablarConAlguien(whatsappDeSoporte())}` }, { status: 429 });
      }
    }

    const body = (await req.json()) as ChatRequestBody;
    const { message, history = [] } = body;

    if (!message || typeof message !== "string" || message.trim().length === 0) {
      return NextResponse.json({ error: "El mensaje es requerido" }, { status: 400 });
    }
    if (message.length > MAX_CARACTERES_DE_SOPORTE) {
      return NextResponse.json({ error: `Tu mensaje es muy largo (máximo ${MAX_CARACTERES_DE_SOPORTE} caracteres). Resúmelo un poco.` }, { status: 400 });
    }

    if (!process.env.OPENAI_API_KEY) {
      console.error("[api/chat] OPENAI_API_KEY is not set");
      return NextResponse.json(
        { error: `El chat de soporte no está disponible en este momento. ${comoHablarConAlguien(whatsappDeSoporte())}` },
        { status: 500 }
      );
    }

    // El historial lo manda el navegador: solo los últimos 6 turnos, cada uno acotado, y solo con los roles de una conversación (nada de
    // «system»), para que una petición manipulada no dispare el costo ni cambie las instrucciones.
    const trimmedHistory = (Array.isArray(history) ? history : [])
      .slice(-6)
      .filter((m) => m && typeof m.content === "string" && (m.role === "user" || m.role === "assistant"))
      .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CARACTERES_DE_SOPORTE) }));

    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: promptDeSoporte() },
      ...trimmedHistory.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: message.trim() },
    ];

    const { default: OpenAI } = await import("openai");
    const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

    const model = process.env.SUPPORT_CHAT_MODEL || "gpt-4.1-nano";

    const response = await openai.chat.completions.create({
      model,
      messages,
      max_tokens: 600,
      temperature: 0.4,
    });

    const reply = limpiarRespuesta(response.choices[0]?.message?.content ?? "");

    // El chat de soporte también gasta: se registra con el uso que dice OpenAI.
    if (process.env.DEMO_MODE !== "true") {
      const uso = tokensDeOpenAI(response, model);
      await registrarConsumo({ tipo: TIPOS.soporte, proveedor: "openai", modelo: uso.modelo, tokens: uso.tokens, userId: session.user.id, ref: null });
    }

    if (!reply) {
      return NextResponse.json(
        { error: "No se pudo generar una respuesta. Intenta de nuevo." },
        { status: 500 }
      );
    }

    return NextResponse.json({ reply });
  } catch (error: unknown) {
    console.error("[api/chat] Error:", error);

    const msg = error instanceof Error ? error.message : String(error);

    if (msg.includes("insufficient_quota") || msg.includes("billing")) {
      return NextResponse.json(
        { error: `El chat de soporte no está disponible en este momento. ${comoHablarConAlguien(whatsappDeSoporte())}` },
        { status: 503 }
      );
    }
    if (msg.includes("rate_limit") || msg.includes("429")) {
      return NextResponse.json(
        { error: "Demasiadas solicitudes. Intenta de nuevo en unos segundos." },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { error: "Error al procesar tu mensaje. Intenta de nuevo." },
      { status: 500 }
    );
  }
}
