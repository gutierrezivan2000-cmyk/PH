import { randomUUID } from "node:crypto";
import { Resend, type CreateBatchOptions } from "resend";

let _resend: Resend | null = null;

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Plain textarea text → simple paragraph HTML (escaped). */
export function textToEmailHtml(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map(
      (para) =>
        `<p style="color:#374151;font-size:14px;line-height:1.7;margin:0 0 16px;">${escapeHtml(
          para
        ).replace(/\n/g, "<br/>")}</p>`
    )
    .join("");
}

function getResend(): Resend {
  if (!_resend) {
    const key = process.env.RESEND_API_KEY;
    if (!key) throw new Error("RESEND_API_KEY no configurada");
    _resend = new Resend(key);
  }
  return _resend;
}

const FROM_EMAIL = process.env.RESEND_FROM_EMAIL || "SOPH.IA <noreply@sophiagrouph.com>";

/* ── Envío por lotes ────────────────────────────────────────────────────── */

const TAMANO_DE_LOTE = 100; // tope del proveedor por petición
const INTENTOS_POR_LOTE = 4;
const PAUSA_ENTRE_LOTES_MS = 550; // el proveedor admite unas 2 peticiones por segundo: sin pausa, el tercer lote se perdía
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Errores que se arreglan esperando: saturación, límite de ritmo, red caída o la misma petición todavía en curso. */
const PASAJEROS = new Set(["rate_limit_exceeded", "application_error", "internal_server_error", "concurrent_idempotent_requests"]);

/**
 * Manda los mensajes en lotes de 100 y devuelve las POSICIONES de los que no salieron.
 * - Un fallo pasajero se reintenta con la MISMA clave de idempotencia: si el proveedor sí había recibido el lote y se perdió la
 *   respuesta, no lo manda otra vez.
 * - Si rechaza el lote por una dirección mal escrita, se repite en modo permisivo: salen los demás y solo falla esa.
 * `clave` identifica el envío (el id del comunicado); dos envíos distintos con el mismo texto llevan claves distintas.
 */
async function enviarPorLotes(mensajes: CreateBatchOptions, clave: string = randomUUID()): Promise<{ fallidos: number[] }> {
  const resend = getResend();
  const fallidos: number[] = [];
  for (let i = 0; i < mensajes.length; i += TAMANO_DE_LOTE) {
    if (i > 0) await esperar(PAUSA_ENTRE_LOTES_MS);
    const lote = mensajes.slice(i, i + TAMANO_DE_LOTE);
    let permisivo = false;
    let listo = false;
    for (let intento = 1; intento <= INTENTOS_POR_LOTE && !listo; intento++) {
      let nombre = "application_error";
      try {
        const res = await resend.batch.send(lote, {
          idempotencyKey: `${clave}/${i / TAMANO_DE_LOTE}${permisivo ? "/p" : ""}`,
          ...(permisivo ? { batchValidation: "permissive" as const } : {}),
        });
        if (!res.error) {
          const rechazados = (res.data as { errors?: { index: number }[] } | null)?.errors ?? [];
          for (const e of rechazados) fallidos.push(i + e.index);
          listo = true;
          break;
        }
        nombre = res.error.name;
        console.error("[email] lote rechazado:", res.error.name, res.error.message);
      } catch (e) {
        console.error("[email] lote fallido:", e instanceof Error ? e.message : e);
      }
      if (nombre === "validation_error" && !permisivo) permisivo = true;
      else if (!PASAJEROS.has(nombre)) break; // llave inválida, cuota del proveedor…: reintentar no sirve
      else if (intento < INTENTOS_POR_LOTE) await esperar(700 * intento);
    }
    if (!listo) fallidos.push(...lote.map((_, j) => i + j));
  }
  return { fallidos };
}

export async function sendPasswordResetEmail(email: string, resetUrl: string): Promise<void> {
  const resend = getResend();

  await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: "Restablece tu contraseña — SOPH.IA",
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:#0C1428;padding:32px 24px;text-align:center;">
      <h1 style="color:#fff;font-size:28px;margin:0;font-weight:800;letter-spacing:-0.5px;">SOPH.IA</h1>
      <p style="color:rgba(255,255,255,0.7);margin:8px 0 0;font-size:13px;">Administración de propiedad horizontal</p>
    </div>
    <div style="padding:32px 24px;">
      <h2 style="color:#1f2937;font-size:20px;margin:0 0 8px;">Restablece tu contraseña</h2>
      <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0 0 24px;">
        Recibimos una solicitud para restablecer la contraseña de tu cuenta. Haz clic en el botón para crear una nueva:
      </p>
      <div style="text-align:center;margin:0 0 24px;">
        <a href="${resetUrl}" style="display:inline-block;background:#1C3160;color:#ffffff;font-size:15px;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;">Crear nueva contraseña</a>
      </div>
      <p style="color:#9ca3af;font-size:12px;line-height:1.5;margin:0;">
        Este enlace expira en 30 minutos. Si no solicitaste el cambio, ignora este correo — tu contraseña actual sigue siendo válida.
      </p>
    </div>
    <div style="border-top:1px solid #f3f4f6;padding:16px 24px;text-align:center;">
      <p style="color:#d1d5db;font-size:11px;margin:0;">SOPH.IA &copy; ${new Date().getFullYear()}</p>
    </div>
  </div>
</body>
</html>`,
  });
}

/**
 * Alert the platform admins when a health check finds a critical subsystem
 * down. Recipients come from ADMIN_EMAILS. Best-effort: never throws.
 */
export async function sendHealthAlertEmail(
  failing: { name: string; detail: string }[]
): Promise<{ sent: number }> {
  const { adminEmails } = await import("@/lib/admin-emails");
  const admins = adminEmails();
  if (admins.length === 0 || !process.env.RESEND_API_KEY) return { sent: 0 };

  const rows = failing
    .map(
      (f) =>
        `<tr><td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;font-weight:700;color:#b91c1c;">${escapeHtml(f.name)}</td><td style="padding:8px 12px;border-bottom:1px solid #f3f4f6;color:#374151;">${escapeHtml(f.detail)}</td></tr>`
    )
    .join("");

  try {
    const resend = getResend();
    const res = await resend.batch.send(
      admins.map((to) => ({
        from: FROM_EMAIL,
        to,
        subject: `⚠️ SOPH.IA — falla crítica en la plataforma (${failing.length})`,
        html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:560px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:#dc2626;padding:24px;text-align:center;">
      <h1 style="color:#fff;font-size:20px;margin:0;font-weight:800;">Chequeo de salud: falla crítica</h1>
    </div>
    <div style="padding:24px;">
      <p style="color:#374151;font-size:14px;line-height:1.6;margin:0 0 16px;">
        El chequeo automático de SOPH.IA detectó ${failing.length} subsistema(s) crítico(s) en falla.
        Revísalo cuanto antes: mientras esté así, esa parte de la plataforma no funciona para tus usuarios.
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">${rows}</table>
      <p style="color:#9ca3af;font-size:12px;margin:20px 0 0;">
        Puedes ver el estado completo en /api/health. Este aviso se repite cada 6 horas mientras persista la falla.
      </p>
    </div>
  </div>
</body></html>`,
      }))
    );
    return { sent: res.error ? 0 : admins.length };
  } catch (e) {
    console.error("[email] health alert failed:", e);
    return { sent: 0 };
  }
}

/**
 * Send each resident their private portal link. `recipients` is a list of
 * { email, url, unitLabel }. Sent via Resend batch (individual `to`).
 */
export async function sendPortalLinkEmails(params: {
  recipients: { email: string; url: string; unitLabel: string }[];
  propertyName: string;
  senderName: string;
  replyTo?: string;
  logoUrl?: string | null;
  brandColor?: string | null;
}): Promise<{ sent: number; failed: number; failedUnits: string[] }> {
  const accent =
    params.brandColor && /^#[0-9a-fA-F]{6}$/.test(params.brandColor) ? params.brandColor : "#1C3160";
  const brandHeader = params.logoUrl
    ? `<img src="${escapeHtml(params.logoUrl)}" alt="${escapeHtml(params.senderName)}" style="max-height:44px;max-width:180px;margin:0 auto;display:block;"/>`
    : `<h1 style="color:#fff;font-size:20px;margin:0;font-weight:800;">${escapeHtml(params.senderName)}</h1>`;

  // Qué unidades quedaron sin enviar. Sin esto el administrador solo veía un
  // número y no tenía forma de saber a quién reenviar: la única salida era
  // repetir el envío masivo, duplicando el correo a los que sí lo recibieron
  // y volviendo a descontar cuota.
  const { fallidos } = await enviarPorLotes(
    params.recipients.map((rcpt) => ({
      from: FROM_EMAIL,
      to: rcpt.email,
      subject: `Tu portal de ${params.propertyName} — ${rcpt.unitLabel}`,
      ...(params.replyTo ? { replyTo: params.replyTo } : {}),
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:480px;margin:32px auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:${accent};padding:24px;text-align:center;">${brandHeader}
      <p style="color:rgba(255,255,255,0.9);margin:8px 0 0;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;">${escapeHtml(params.propertyName)}</p>
    </div>
    <div style="padding:28px 24px;">
      <h2 style="color:#1f2937;font-size:18px;margin:0 0 8px;">Portal de tu unidad (${escapeHtml(rcpt.unitLabel)})</h2>
      <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0 0 20px;">
        Consulta los comunicados y los documentos de la copropiedad, y resuelve dudas del reglamento, desde este enlace personal. No necesitas usuario ni contraseña.
      </p>
      <div style="text-align:center;margin:0 0 20px;">
        <a href="${rcpt.url}" style="display:inline-block;background:${accent};color:#fff;font-size:15px;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;">Abrir mi portal</a>
      </div>
      <p style="color:#9ca3af;font-size:12px;line-height:1.5;margin:0;word-break:break-all;">
        O copia este enlace: ${rcpt.url}<br/><br/>
        Este enlace es personal de tu unidad — no lo compartas. Te recomendamos guardarlo en tus
        favoritos; si lo pierdes, puedes recuperarlo con tu correo desde la página del portal.
      </p>
    </div>
  </div>
</body></html>`,
    }))
  );
  return {
    sent: params.recipients.length - fallidos.length,
    failed: fallidos.length,
    failedUnits: fallidos.map((i) => params.recipients[i].unitLabel),
  };
}

/**
 * Avisa a quien grabó una reunión que ya está lista (transcripción completa y, si salió, el resumen). Solo lleva el título,
 * la copropiedad, la duración y el enlace: nada del contenido de la reunión viaja por correo. Best-effort: nunca lanza, un
 * correo que no sale no puede tumbar el procesamiento.
 */
export async function sendMeetingReadyEmail(params: {
  to: string;
  title: string;
  propertyName: string;
  duration: string;
  url: string;
}): Promise<{ sent: boolean }> {
  if (!params.to || !process.env.RESEND_API_KEY) return { sent: false };
  const titulo = params.title.replace(/\s+/g, " ").trim().slice(0, 140) || "Reunión";
  try {
    const resend = getResend();
    const res = await resend.emails.send({
      from: FROM_EMAIL,
      to: params.to,
      subject: `Tu reunión «${titulo}» ya está lista — SOPH.IA`,
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:#0C1428;padding:28px 24px;text-align:center;">
      <h1 style="color:#fff;font-size:26px;margin:0;font-weight:800;letter-spacing:-0.5px;">SOPH.IA</h1>
    </div>
    <div style="padding:28px 24px;">
      <h2 style="color:#1f2937;font-size:19px;margin:0 0 8px;">Tu reunión ya está lista</h2>
      <p style="color:#374151;font-size:15px;font-weight:600;margin:0 0 4px;">${escapeHtml(titulo)}</p>
      <p style="color:#6b7280;font-size:13px;line-height:1.5;margin:0 0 20px;">${escapeHtml(params.propertyName)}${params.duration ? ` · ${escapeHtml(params.duration)}` : ""}</p>
      <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0 0 24px;">
        Ya puedes leer la transcripción completa, con quién habla y en qué minuto, y revisar los nombres de cada voz.
      </p>
      <div style="text-align:center;margin:0 0 20px;">
        <a href="${escapeHtml(params.url)}" style="display:inline-block;background:#1C3160;color:#ffffff;font-size:15px;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;">Abrir la reunión</a>
      </div>
      <p style="color:#9ca3af;font-size:12px;line-height:1.5;margin:0;">Por privacidad, este correo no incluye nada del contenido de la reunión.</p>
    </div>
    <div style="border-top:1px solid #f3f4f6;padding:16px 24px;text-align:center;">
      <p style="color:#d1d5db;font-size:11px;margin:0;">SOPH.IA &copy; ${new Date().getFullYear()}</p>
    </div>
  </div>
</body></html>`,
    });
    return { sent: !res.error };
  } catch (e) {
    console.error("[email] meeting ready failed:", e);
    return { sent: false };
  }
}

/** El mismo marco de los avisos de la plataforma: título, datos y un botón. */
function correoDeAviso(p: { titulo: string; destacado: string; detalle?: string; texto: string; boton: string; url: string; pie?: string }): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:#0C1428;padding:28px 24px;text-align:center;">
      <h1 style="color:#fff;font-size:26px;margin:0;font-weight:800;letter-spacing:-0.5px;">SOPH.IA</h1>
    </div>
    <div style="padding:28px 24px;">
      <h2 style="color:#1f2937;font-size:19px;margin:0 0 8px;">${escapeHtml(p.titulo)}</h2>
      <p style="color:#374151;font-size:15px;font-weight:600;margin:0 0 4px;">${escapeHtml(p.destacado)}</p>
      ${p.detalle ? `<p style="color:#6b7280;font-size:13px;line-height:1.5;margin:0 0 4px;">${escapeHtml(p.detalle)}</p>` : ""}
      <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:16px 0 24px;">${escapeHtml(p.texto)}</p>
      <div style="text-align:center;margin:0 0 20px;">
        <a href="${escapeHtml(p.url)}" style="display:inline-block;background:#1C3160;color:#ffffff;font-size:15px;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;">${escapeHtml(p.boton)}</a>
      </div>
      ${p.pie ? `<p style="color:#9ca3af;font-size:12px;line-height:1.5;margin:0;">${escapeHtml(p.pie)}</p>` : ""}
    </div>
    <div style="border-top:1px solid #f3f4f6;padding:16px 24px;text-align:center;">
      <p style="color:#d1d5db;font-size:11px;margin:0;">SOPH.IA &copy; ${new Date().getFullYear()}</p>
    </div>
  </div>
</body></html>`;
}

/**
 * La reunión no terminó: se quedó sin horas (`sin_cupo`) o falló (`error`). La pantalla promete «te avisamos por correo», y quien cerró la
 * página solo se enteraba si la reunión salía bien. Dice qué pasó y qué hacer; nada del contenido. Best-effort: nunca lanza.
 */
export async function sendMeetingStoppedEmail(params: {
  to: string;
  title: string;
  propertyName: string;
  causa: "sin_cupo" | "error";
  /** El motivo que ya se muestra en la reunión («Dura 3 h y te quedan 2 h…»). */
  motivo: string;
  /** Tener más horas no la arregla (pasa del máximo por reunión): el motivo ya dice qué hacer. */
  sinSalida?: boolean;
  url: string;
  /** Una clave por transición: un reintento del mismo aviso no lo manda dos veces. */
  clave: string;
}): Promise<{ sent: boolean }> {
  if (!params.to || !process.env.RESEND_API_KEY) return { sent: false };
  const titulo = params.title.replace(/\s+/g, " ").trim().slice(0, 140) || "Reunión";
  const sinHoras = params.causa === "sin_cupo";
  try {
    const res = await getResend().emails.send(
      {
        from: FROM_EMAIL,
        to: params.to,
        subject: sinHoras && !params.sinSalida ? `Tu reunión «${titulo}» necesita más horas — SOPH.IA` : `No pudimos terminar tu reunión «${titulo}» — SOPH.IA`,
        html: correoDeAviso({
          titulo: sinHoras && !params.sinSalida ? "Tu reunión está esperando horas" : "No pudimos terminar tu reunión",
          destacado: titulo,
          detalle: params.propertyName,
          texto: params.sinSalida
            ? `${params.motivo.trim()} El audio está guardado.`
            : sinHoras
            ? `${params.motivo.trim()} El audio está guardado: cuando tengas horas, ábrela y toca «Procesar de nuevo».`
            : `${params.motivo.trim()} El audio está guardado: ábrela y toca «Reintentar». Si vuelve a pasar, escríbenos desde Configuración, en Soporte.`,
          boton: "Abrir la reunión",
          url: params.url,
          pie: "Por privacidad, este correo no incluye nada del contenido de la reunión.",
        }),
      },
      { idempotencyKey: params.clave }
    );
    return { sent: !res.error };
  } catch (e) {
    console.error("[email] aviso de reunión detenida:", e instanceof Error ? e.message : e);
    return { sent: false };
  }
}

/** Avisa a quien abrió un ticket que el equipo le respondió. Lleva el asunto, no la respuesta. Best-effort: nunca lanza. */
export async function sendTicketReplyEmail(params: { to: string; subject: string; url: string; clave: string }): Promise<{ sent: boolean }> {
  if (!params.to || !process.env.RESEND_API_KEY) return { sent: false };
  const asunto = params.subject.replace(/\s+/g, " ").trim().slice(0, 140) || "Tu ticket";
  try {
    const res = await getResend().emails.send(
      {
        from: FROM_EMAIL,
        to: params.to,
        subject: `Respondimos tu ticket «${asunto}» — SOPH.IA`,
        html: correoDeAviso({
          titulo: "Respondimos tu ticket",
          destacado: asunto,
          texto: "Lee la respuesta y contéstanos en el mismo ticket. No respondas a este correo: no lo recibimos.",
          boton: "Leer la respuesta",
          url: params.url,
        }),
      },
      { idempotencyKey: `ticket-respuesta/${params.clave}` }
    );
    return { sent: !res.error };
  } catch (e) {
    console.error("[email] aviso de ticket:", e instanceof Error ? e.message : e);
    return { sent: false };
  }
}

const TIPO_DE_PQRS: Record<string, string> = { peticion: "Petición", queja: "Queja", reclamo: "Reclamo", sugerencia: "Sugerencia" };

/**
 * Avisa al administrador que un residente radicó una PQRS. Lleva el asunto y la unidad, no el mensaje ni el contacto del residente:
 * eso se lee en la bandeja. No gasta el cupo de comunicados. Best-effort: nunca lanza.
 */
export async function sendPqrsAlertEmail(params: {
  to: string;
  code: string;
  type: string;
  subject: string;
  unitLabel: string;
  propertyName: string;
  /** «Vence en 15 días hábiles (15 ene)». */
  plazo: string;
  url: string;
}): Promise<{ sent: boolean }> {
  if (!params.to || !process.env.RESEND_API_KEY) return { sent: false };
  const tipo = TIPO_DE_PQRS[params.type] ?? "Solicitud";
  const asunto = params.subject.replace(/\s+/g, " ").trim();
  try {
    const res = await getResend().emails.send(
      {
        from: FROM_EMAIL,
        to: params.to,
        subject: `${tipo} nueva de ${params.unitLabel} — ${params.propertyName} (${params.code})`.replace(/\s+/g, " ").slice(0, 180),
        html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:#0C1428;padding:28px 24px;text-align:center;">
      <h1 style="color:#fff;font-size:26px;margin:0;font-weight:800;letter-spacing:-0.5px;">SOPH.IA</h1>
    </div>
    <div style="padding:28px 24px;">
      <h2 style="color:#1f2937;font-size:19px;margin:0 0 8px;">Tienes una ${tipo.toLowerCase()} nueva</h2>
      <p style="color:#374151;font-size:15px;font-weight:600;margin:0 0 4px;">${escapeHtml(asunto)}</p>
      <p style="color:#6b7280;font-size:13px;line-height:1.5;margin:0 0 16px;">${escapeHtml(params.unitLabel)} · ${escapeHtml(params.propertyName)} · ${escapeHtml(params.code)}</p>
      ${params.plazo ? `<p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0 0 24px;">Plazo de referencia para responder: <strong>${escapeHtml(params.plazo)}</strong>.</p>` : ""}
      <div style="text-align:center;margin:0 0 8px;">
        <a href="${escapeHtml(params.url)}" style="display:inline-block;background:#1C3160;color:#ffffff;font-size:15px;font-weight:700;padding:14px 32px;border-radius:12px;text-decoration:none;">Leer y responder</a>
      </div>
    </div>
    <div style="border-top:1px solid #f3f4f6;padding:16px 24px;text-align:center;">
      <p style="color:#d1d5db;font-size:11px;margin:0;">SOPH.IA &copy; ${new Date().getFullYear()}</p>
    </div>
  </div>
</body></html>`,
      },
      { idempotencyKey: `pqrs-aviso/${params.code}` }
    );
    return { sent: !res.error };
  } catch (e) {
    console.error("[email] aviso de PQRS:", e instanceof Error ? e.message : e);
    return { sent: false };
  }
}

export interface AnnouncementEmailParams {
  recipients: string[];
  subject: string;
  /** Already-safe HTML body (use textToEmailHtml for plain text). */
  contentHtml: string;
  propertyName: string;
  senderName: string;
  /** Replies from residents go straight to the admin. */
  replyTo?: string;
  logoUrl?: string | null;
  brandColor?: string | null;
  /** Por qué recibe este correo (texto plano). Por omisión, el del directorio de la copropiedad. */
  pie?: string;
  /** Identifica este envío ante el proveedor (el id del comunicado): un reintento con la misma clave no lo repite. */
  clave?: string;
}

/**
 * Send a comunicado to many recipients via Resend's batch API (chunks of 100,
 * individual `to` per message — recipients never see each other).
 * `sent` cuenta los que ACEPTÓ el proveedor (no confirma entrega ni lectura) y `fallidos` son las direcciones que no salieron.
 */
export async function sendAnnouncementEmails(
  params: AnnouncementEmailParams
): Promise<{ sent: number; failed: number; fallidos: string[] }> {
  const accent = params.brandColor && /^#[0-9a-fA-F]{6}$/.test(params.brandColor)
    ? params.brandColor
    : "#1C3160";

  const brandHeader = params.logoUrl
    ? `<img src="${escapeHtml(params.logoUrl)}" alt="${escapeHtml(params.senderName)}" style="max-height:48px;max-width:200px;margin:0 auto;display:block;"/>`
    : `<h1 style="color:#fff;font-size:22px;margin:0;font-weight:800;letter-spacing:-0.5px;">${escapeHtml(params.senderName)}</h1>`;

  const pie =
    params.pie ??
    (params.replyTo
      ? "Lo recibes porque tu correo está en el directorio de la copropiedad: si no quieres recibir más, responde a este mensaje y pídele a la administración que lo retire."
      : "");

  const html = `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:560px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:${accent};padding:28px 24px;text-align:center;">
      ${brandHeader}
      <p style="color:rgba(255,255,255,0.85);margin:10px 0 0;font-size:12px;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(params.propertyName)}</p>
    </div>
    <div style="padding:32px 28px;">
      <h2 style="color:#1f2937;font-size:19px;margin:0 0 16px;">${escapeHtml(params.subject)}</h2>
      ${params.contentHtml}
    </div>
    <div style="border-top:1px solid #f3f4f6;padding:16px 24px;text-align:center;">
      <p style="color:#9ca3af;font-size:11px;margin:0 0 4px;">Mensaje de la administración de ${escapeHtml(params.propertyName)}.${escapeHtml(pie ? ` ${pie}` : "")}</p>
      <p style="color:#d1d5db;font-size:11px;margin:0;">Enviado con SOPH.IA &copy; ${new Date().getFullYear()}</p>
    </div>
  </div>
</body>
</html>`;

  const { fallidos } = await enviarPorLotes(
    params.recipients.map((to) => ({
      from: FROM_EMAIL,
      to,
      subject: params.subject,
      html,
      // «Cancelar suscripción» del cliente de correo: le escribe a la administración, que es quien lleva el directorio.
      ...(params.replyTo
        ? { replyTo: params.replyTo, headers: { "List-Unsubscribe": `<mailto:${params.replyTo}?subject=${encodeURIComponent("No quiero recibir más correos de la copropiedad")}>` } }
        : {}),
    })),
    params.clave
  );
  return { sent: params.recipients.length - fallidos.length, failed: fallidos.length, fallidos: fallidos.map((i) => params.recipients[i]) };
}

export async function sendVerificationEmail(email: string, code: string): Promise<void> {
  const resend = getResend();

  await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: "Verifica tu cuenta — SOPH.IA",
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;background:#f4f4f5;">
  <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">
    <div style="background:#0C1428;padding:32px 24px;text-align:center;">
      <h1 style="color:#fff;font-size:28px;margin:0;font-weight:800;letter-spacing:-0.5px;">SOPH.IA</h1>
      <p style="color:rgba(255,255,255,0.7);margin:8px 0 0;font-size:13px;">Administración de propiedad horizontal</p>
    </div>
    <div style="padding:32px 24px;">
      <h2 style="color:#1f2937;font-size:20px;margin:0 0 8px;">Verifica tu correo</h2>
      <p style="color:#6b7280;font-size:14px;line-height:1.6;margin:0 0 24px;">
        Escribe este código en la página de verificación para activar tu cuenta:
      </p>
      <div style="background:#F3F5F9;border:2px solid #CDD5E4;border-radius:12px;padding:20px;text-align:center;margin:0 0 24px;">
        <span style="font-size:36px;font-weight:800;letter-spacing:8px;color:#1C3160;">${code}</span>
      </div>
      <p style="color:#9ca3af;font-size:12px;line-height:1.5;margin:0;">
        El código vence en 15 minutos. Si no lo pediste, ignora este correo.
      </p>
    </div>
    <div style="border-top:1px solid #f3f4f6;padding:16px 24px;text-align:center;">
      <p style="color:#d1d5db;font-size:11px;margin:0;">SOPH.IA &copy; ${new Date().getFullYear()}</p>
    </div>
  </div>
</body>
</html>`,
  });
}
