export const runtime = "nodejs";
export const maxDuration = 60;

import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { exigirModulo } from "@/lib/modulos-acceso";
import { ENTRENAMIENTOS } from "@/lib/agentes/entrenamiento";

const IS_DEMO = process.env.DEMO_MODE === "true";

/**
 * One-shot Hermes drafting for the comunicados module. This does NOT unlock
 * the full Hermes chat agent (that stays an add-on) — it's a single
 * "redáctame esta circular" call embedded in the module, available to every
 * active plan. Cost ≈ USD $0.01–0.03 per draft; rate-limited per user.
 */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  {
    const puerta = await exigirModulo("comunicados", { escribe: true });
    if ("error" in puerta) return puerta.error;
  }

  const body = await req.json().catch(() => ({}));
  const { propertyName, brief } = body as { propertyName?: string; brief?: string };

  if (!brief?.trim() || brief.length > 1500) {
    return NextResponse.json(
      { error: "Describe brevemente qué debe comunicar la circular (máx. 1500 caracteres)." },
      { status: 400 }
    );
  }

  if (IS_DEMO) {
    return NextResponse.json({
      subject: "Comunicado de la administración",
      content: `Estimados residentes:\n\n${brief.trim()}\n\nAgradecemos su atención.\n\nCordialmente,\nLa Administración`,
    });
  }

  try {
    const { checkSubscriptionAccess } = await import("@/lib/usage");
    const access = await checkSubscriptionAccess(session.user.id);
    if (!access.allowed) {
      return NextResponse.json(
        { error: access.reason || "Necesitas una suscripción activa." },
        { status: 403 }
      );
    }

    // Protect AI spend: 10 drafts per hour per user.
    const { rateLimit } = await import("@/lib/rate-limit");
    const rl = await rateLimit(`draft-comunicado:${session.user.id}`, {
      max: 10,
      windowMs: 60 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Alcanzaste el límite de borradores por hora. Intenta más tarde." },
        { status: 429 }
      );
    }

    // 30 al día además de los 10 por hora: un administrador redacta unas pocas circulares al día, no cientos.
    const rlDia = await rateLimit(`draft-comunicado-dia:${session.user.id}`, { max: 30, windowMs: 24 * 60 * 60 * 1000 });
    if (!rlDia.allowed) {
      return NextResponse.json({ error: "Alcanzaste el límite de borradores de hoy. Intenta mañana." }, { status: 429 });
    }

    const { generateWithClaude } = await import("@/lib/ai-client");

    const system = `Eres Hermes, quien redacta las comunicaciones de una administración de propiedad horizontal en Colombia.

${ENTRENAMIENTOS.hermes.nucleo.trim()}

Tarea especifica: redacta UNA circular/comunicado oficial listo para enviar por correo a los residentes de una copropiedad.
Formato de salida OBLIGATORIO:
- Primera linea: "ASUNTO: <asunto corto y claro, max 100 caracteres>"
- Linea en blanco
- Cuerpo del comunicado (saludo, contenido claro y cordial, despedida y firma "La Administración").
No agregues nada fuera de ese formato. No uses markdown ni asteriscos.`;

    // El nombre viene del cuerpo de la petición y entra al prompt: se acota (un nombre de copropiedad no pasa de unos 120 caracteres).
    const nombre = (typeof propertyName === "string" ? propertyName : "").trim().slice(0, 120);
    const user = `Copropiedad: ${nombre || "la copropiedad"}.
Lo que debe comunicar: ${brief.trim()}`;

    const { text } = await generateWithClaude(system, user, undefined, { timeoutMs: 25_000, maxTokens: 4_000, consumo: { tipo: "comunicado_draft", userId: session.user.id, ref: null } }); // 25s x2 intentos = 50s < maxDuration 60

    // Parse "ASUNTO: ..." first line; the rest is the body.
    let subject = "Comunicado de la administración";
    let content = text.trim();
    const match = content.match(/^ASUNTO:\s*(.+)$/im);
    if (match) {
      subject = match[1].trim().slice(0, 150);
      content = content.replace(/^ASUNTO:\s*.+$/im, "").trim();
    }

    return NextResponse.json({ subject, content });
  } catch (error) {
    console.error("[announcements draft]", error);
    // ai-client translates the common causes (modelo, créditos, auth, saturación)
    // into clear Spanish messages that contain "IA"; surface those, else generic.
    const msg =
      error instanceof Error && /IA|API|saturado|creditos/i.test(error.message)
        ? error.message
        : "No se pudo generar el borrador. Intenta de nuevo.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
