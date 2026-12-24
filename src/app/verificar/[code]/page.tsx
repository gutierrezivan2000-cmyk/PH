export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import type { Metadata } from "next";
import { db } from "@/lib/db";
import { CheckCircle2, XCircle, ShieldQuestion } from "lucide-react";

// La página muestra el nombre del titular y la unidad: se abre con el código, no desde un buscador.
export const metadata: Metadata = { title: "Verificación de documentos", robots: { index: false, follow: false } };

const TYPE_LABELS: Record<string, string> = {
  paz_y_salvo: "Paz y Salvo",
  residencia: "Certificado de Residencia",
};

function fecha(d: Date): string {
  return d.toLocaleDateString("es-CO", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Bogota",
  });
}

/** Mask a document number: keep last 3 chars. */
function maskDoc(doc: string): string {
  if (doc.length <= 3) return doc;
  return "•".repeat(Math.max(3, doc.length - 3)) + doc.slice(-3);
}

interface Meta {
  recipientDocument?: string;
  validUntil?: string;
}

export default async function VerificarPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;

  // Consulta pública: se limita por IP para que no sirva para probar códigos en masa (los códigos de 72 bits no se adivinan,
  // pero el abuso sigue sin ser gratis).
  let limitado = false;
  // La base falló al buscar el certificado: no se puede decir que no exista (sería llamar falso a un documento auténtico).
  let fallo = false;
  if (process.env.DEMO_MODE !== "true") {
    try {
      const { headers } = await import("next/headers");
      const { rateLimit } = await import("@/lib/rate-limit");
      const h = await headers();
      // Se toma el ÚLTIMO valor de x-forwarded-for: el que añade la plataforma. El primero lo escribe el cliente y se puede falsificar
      // para no agotar nunca el límite.
      const ultimo = (h.get("x-forwarded-for") || "").split(",").map((x) => x.trim()).filter(Boolean).pop();
      const ip = ultimo || h.get("x-real-ip") || "desconocida";
      // failClosed: si la base falla al contar, se deniega (misma pantalla de «Demasiadas consultas»): sin contador no hay freno,
      // y consultar un certificado necesita la base de todos modos.
      limitado = !(await rateLimit(`verificar:${ip}`, { max: 60, windowMs: 10 * 60 * 1000, failClosed: true })).allowed;
    } catch {
      // Mejor esfuerzo: si fallan los encabezados o la carga del limitador (no el conteo, que rateLimit ya resuelve solo), no se
      // bloquea la verificación.
    }
  }

  let cert: {
    type: string;
    recipientName: string;
    unitLabel: string;
    status: string;
    createdAt: Date;
    revokedAt: Date | null;
    meta: unknown;
    property: { name: string; city: string | null };
  } | null = null;

  // Only well-formed codes hit the DB (defensive against scanning noise).
  // Demo mode never touches the DB (db is a stub there) → "no encontrado".
  if (!limitado && process.env.DEMO_MODE !== "true" && /^[A-Za-z0-9_-]{8,40}$/.test(code)) {
    try {
      const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
      await ensureAdminSchema();
      cert = await db.certificate.findUnique({
        where: { verifyCode: code },
        select: {
          type: true,
          recipientName: true,
          unitLabel: true,
          status: true,
          createdAt: true,
          revokedAt: true,
          meta: true,
          property: { select: { name: true, city: true } },
        },
      });
    } catch (e) {
      console.error("[verificar]", e);
      fallo = true;
    }
  }

  const meta = (cert?.meta as Meta | null) || {};
  const isValid = cert?.status === "valid";

  // A paz y salvo past its "hasta" date is authentic but no longer in force —
  // never show it as "vigente" to a third party scanning the QR.
  const todayBogota = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Bogota",
  }).format(new Date()); // "YYYY-MM-DD" — lexical compare is safe for ISO dates
  const isExpired =
    isValid &&
    typeof meta.validUntil === "string" &&
    meta.validUntil < todayBogota;

  const mono: React.CSSProperties = {
    fontFamily: "var(--font-mono, monospace)",
    fontSize: 10,
    letterSpacing: "0.16em",
    textTransform: "uppercase",
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10"
      style={{ background: "var(--surface-0)" }}
    >
      <div className="w-full max-w-md">
        {/* Brand */}
        <div className="flex flex-col items-center mb-6">
          <div
            className="h-12 w-12 rounded-2xl flex items-center justify-center text-lg font-bold text-white mb-3"
            style={{
              background: "linear-gradient(135deg, var(--accent), var(--accent-lo))",
              boxShadow: "0 0 32px rgb(var(--accent-rgb) / 0.35)",
            }}
          >
            S
          </div>
          <p style={{ ...mono, color: "var(--ink-3)" }}>
            SOPH.IA · Verificación de documentos
          </p>
        </div>

        <div
          className="rounded-2xl border p-7"
          style={{
            background: "var(--surface-2)",
            borderColor: !cert
              ? "rgb(var(--warn-rgb) / 0.3)"
              : isExpired
                ? "rgb(var(--warn-rgb) / 0.3)"
                : isValid
                  ? "rgb(var(--ok-rgb) / 0.3)"
                  : "rgb(var(--danger-rgb) / 0.3)",
          }}
        >
          {!cert ? (
            <>
              <div className="flex items-center gap-3 mb-4">
                <ShieldQuestion className="h-8 w-8 flex-shrink-0" style={{ color: "var(--warn-text)" }} />
                <div>
                  <p className="text-[16px] font-semibold" style={{ color: "var(--warn-text)" }}>
                    {limitado
                      ? "Demasiadas consultas. Intenta en unos minutos"
                      : fallo
                        ? "No pudimos consultar el documento"
                        : "Documento no encontrado"}
                  </p>
                  <p className="text-[12px]" style={{ color: "var(--ink-3)" }}>
                    Código: <span style={{ fontFamily: "monospace" }}>{code.slice(0, 40)}</span>
                  </p>
                </div>
              </div>
              {limitado || fallo ? (
                <p className="text-[13px] leading-relaxed" style={{ color: "var(--ink-2)" }}>
                  No pudimos consultar el documento en este momento. <strong>Esto no significa que sea falso</strong>:
                  vuelva a intentarlo en unos minutos.
                </p>
              ) : (
                <p className="text-[13px] leading-relaxed" style={{ color: "var(--ink-2)" }}>
                  No existe ningún certificado con este código. El documento que lo cita
                  <strong> no debe considerarse auténtico</strong>. Verifique que la URL o el
                  código QR correspondan exactamente al documento recibido.
                </p>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center gap-3 mb-5">
                {isExpired ? (
                  <ShieldQuestion className="h-8 w-8 flex-shrink-0" style={{ color: "var(--warn-text)" }} />
                ) : isValid ? (
                  <CheckCircle2 className="h-8 w-8 flex-shrink-0" style={{ color: "var(--ok-text)" }} />
                ) : (
                  <XCircle className="h-8 w-8 flex-shrink-0" style={{ color: "var(--danger-text)" }} />
                )}
                <div>
                  <p
                    className="text-[16px] font-semibold"
                    style={{ color: isExpired ? "var(--warn-text)" : isValid ? "var(--ok)" : "var(--danger)" }}
                  >
                    {isExpired
                      ? "Documento auténtico · vigencia vencida"
                      : isValid
                        ? "Documento auténtico y vigente"
                        : "Documento REVOCADO"}
                  </p>
                  <p className="text-[12px]" style={{ color: "var(--ink-3)" }}>
                    {TYPE_LABELS[cert.type] || "Certificado"}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                {[
                  { label: "Copropiedad", value: cert.property.name + (cert.property.city ? ` · ${cert.property.city}` : "") },
                  { label: "Unidad", value: cert.unitLabel },
                  { label: "Titular", value: cert.recipientName },
                  ...(meta.recipientDocument
                    ? [{ label: "Documento", value: maskDoc(meta.recipientDocument) }]
                    : []),
                  { label: "Expedido", value: fecha(cert.createdAt) },
                  ...(meta.validUntil
                    ? [{ label: "Válido hasta", value: fecha(new Date(`${meta.validUntil}T12:00:00`)) }]
                    : []),
                  ...(!isValid && cert.revokedAt
                    ? [{ label: "Revocado el", value: fecha(cert.revokedAt) }]
                    : []),
                ].map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-4 pb-2.5"
                    style={{ borderBottom: "1px solid rgb(var(--veil-rgb) / 0.06)" }}
                  >
                    <span style={{ ...mono, color: "var(--ink-3)" }} className="mt-0.5">
                      {row.label}
                    </span>
                    <span className="text-[13.5px] text-right" style={{ color: "var(--ink)" }}>
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <p className="text-[11px] leading-relaxed mt-5" style={{ color: "var(--ink-4)" }}>
                {isExpired
                  ? "Este certificado es auténtico pero su periodo de validez ya venció. Solicite a la administración uno actualizado."
                  : isValid
                    ? "Este certificado fue expedido digitalmente por la administración de la copropiedad a través de SOPH.IA y refleja el estado de la unidad en la fecha de expedición. Compare los datos anteriores con el documento físico o PDF recibido."
                    : "Este certificado fue revocado por la administración y ya no es válido, aunque el documento físico o PDF siga circulando."}
              </p>
            </>
          )}
        </div>

        <p className="text-center mt-6" style={{ ...mono, color: "var(--ink-4)" }}>
          sophia · gestión inteligente de propiedad horizontal
        </p>
      </div>
    </div>
  );
}
