export const dynamic = "force-dynamic";
export const runtime = "nodejs";

import type { Metadata } from "next";
import { db } from "@/lib/db";
import { fmtCOP, computeUnitSummary } from "@/lib/cartera";
import { waLink, residentToAdminMessage } from "@/lib/whatsapp";
import { Home, FileText, Megaphone, Wallet, CheckCircle2, AlertCircle, Sparkles } from "lucide-react";
import { PortalPqrs } from "./PortalPqrs";
import { PortalAssistant } from "./PortalAssistant";
import { PortalPay } from "./PortalPay";
import { moduloAbiertoParaPropietario } from "@/lib/modulos-acceso";
import { blobEsDeLaCopropiedad } from "@/lib/documento-propiedad";

// El enlace ES la credencial de la unidad: nunca en un buscador (la política de referencia del sitio ya no manda la ruta a terceros).
export const metadata: Metadata = { title: "Portal de tu unidad", robots: { index: false, follow: false } };

const DOC_LABELS: Record<string, string> = {
  reglamento_interno: "Reglamento interno",
  manual_convivencia: "Manual de convivencia",
  otro: "Documento",
};

function fecha(d: Date | string): string {
  return new Date(d).toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "America/Bogota",
  });
}

interface Movement {
  date: Date;
  concept: string;
  charge: number | null;
  payment: number | null;
}

function NotFound() {
  return (
    <div style={{ minHeight: "100vh", background: "#f4f4f5", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif" }}>
      <div style={{ maxWidth: 400, textAlign: "center", background: "#fff", borderRadius: 16, padding: 40, boxShadow: "0 4px 24px rgba(0,0,0,0.08)" }}>
        <AlertCircle style={{ width: 40, height: 40, color: "#f59e0b", margin: "0 auto 12px" }} />
        <h1 style={{ fontSize: 18, fontWeight: 700, color: "#1f2937", margin: "0 0 8px" }}>Enlace no válido</h1>
        <p style={{ fontSize: 14, color: "#6b7280", lineHeight: 1.6, margin: 0 }}>
          Este enlace no corresponde a ninguna unidad, o fue actualizado por la administración.
          Solicita el enlace vigente a la administración de tu copropiedad.
        </p>
      </div>
    </div>
  );
}

export default async function ResidentPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const IS_DEMO = process.env.DEMO_MODE === "true";
  if (!IS_DEMO && !/^[A-Za-z0-9_-]{16,48}$/.test(token)) return <NotFound />;

  interface UnitView {
    label: string;
    residentName: string | null;
    propertyId: string;
    property: { name: string; city: string | null; whatsapp: string | null };
  }
  interface AdminView {
    name: string | null;
    company: string | null;
    logoUrl: string | null;
    brandColor: string | null;
    epaycoPublicKey: string | null;
    epaycoPCustId?: string | null;
    epaycoTest?: boolean;
    /** Solo si hay P_KEY guardada: la llave no se lleva a la página. */
    tienePKey?: boolean;
  }
  interface AnnouncementView {
    id: string;
    subject: string;
    content: string;
    sentAt: Date | string | null;
    createdAt: Date | string;
  }
  interface DocumentView {
    id: string;
    type: string;
    name: string;
    url: string;
  }

  let unit: UnitView | null = null;
  let carteraAbierta = false;
  let pqrsAbierta = false;
  let pqrsRecibe = false;
  let admin: AdminView | null = null;
  let announcements: AnnouncementView[] = [];
  let documents: DocumentView[] = [];
  let summary: ReturnType<typeof computeUnitSummary>;
  let movements: Movement[] = [];
  // Una unidad sin un solo cobro ni pago da saldo $0, pero eso no significa «al día»: la administración no lleva su cartera aquí.
  let carteraConDatos = true;

  if (IS_DEMO) {
    // El demo es una superficie de venta: los tokens sembrados en
    // demo-store deben abrir un portal real, no "enlace no válido" — igual
    // que /dashboard/residentes ya muestra esos mismos enlaces como activos.
    const { getProperties, getDemoUnits, getDemoAnnouncements, getDemoDocuments, DEMO_USER } = await import(
      "@/lib/demo-store"
    );
    const props = getProperties(DEMO_USER.id);
    let match: ReturnType<typeof getDemoUnits>[number] | null = null;
    let propName = "";
    let propCity: string | null = null;
    for (const p of props) {
      const found = getDemoUnits(p.id).find((u) => u.portalToken === token);
      if (found) {
        match = found;
        propName = p.name;
        propCity = p.city;
        break;
      }
    }
    if (!match) return <NotFound />;

    unit = {
      label: match.label,
      residentName: match.residentName,
      propertyId: match.propertyId,
      property: { name: propName, city: propCity, whatsapp: "3001234567" },
    };
    admin = { name: DEMO_USER.name, company: null, logoUrl: null, brandColor: null, epaycoPublicKey: null };
    announcements = getDemoAnnouncements(match.propertyId).map((a) => ({
      id: a.id,
      subject: a.subject,
      content: a.content,
      sentAt: a.sentAt,
      createdAt: a.createdAt,
    }));
    documents = getDemoDocuments(match.propertyId);
    summary = {
      charged: 0,
      paid: 0,
      balance: match.balance,
      overdueAmount: match.overdueAmount,
      overdueDays: match.overdueDays,
    };
    // Sin cargos/pagos individuales en el demo — el resumen ya cuenta la
    // historia; el detalle de movimientos es decorativo y opcional.
    movements = [];
  } else {
    try {
      const { ensureAdminSchema } = await import("@/lib/ensure-admin-schema");
      await ensureAdminSchema();
    } catch {
      /* best effort */
    }

    const dbUnit = await db.unit
      .findUnique({
        where: { portalToken: token },
        include: {
          property: { select: { name: true, city: true, userId: true, whatsapp: true } },
          charges: { orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }] },
          payments: { orderBy: { receivedAt: "asc" } },
        },
      })
      .catch(() => null);
    if (!dbUnit) return <NotFound />;
    unit = dbUnit;

    const [dbAdmin, dbAnnouncements, dbDocuments] = await Promise.all([
      db.user.findUnique({
        where: { id: dbUnit.property.userId },
        select: { name: true, company: true, logoUrl: true, brandColor: true, epaycoPublicKey: true, epaycoPCustId: true, epaycoPKey: true, epaycoTest: true },
      }),
      db.announcement.findMany({
        // Solo los que salieron: uno a medio enviar o que falló no se muestra como comunicado.
        where: { propertyId: dbUnit.propertyId, status: "sent" },
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { id: true, subject: true, content: true, sentAt: true, createdAt: true },
      }),
      db.propertyDocument.findMany({
        where: { propertyId: dbUnit.propertyId },
        orderBy: { createdAt: "desc" },
        select: { id: true, type: true, name: true, url: true },
      }),
    ]);
    // Cartera y PQRS están en lanzamiento gradual: el portal los muestra solo si el módulo está abierto para el administrador.
    const { ownerHasCarteraPlan } = await import("@/lib/cartera-server");
    [carteraAbierta, pqrsAbierta, pqrsRecibe] = await Promise.all([
      moduloAbiertoParaPropietario("cartera", dbUnit.property.userId),
      moduloAbiertoParaPropietario("pqrs", dbUnit.property.userId),
      ownerHasCarteraPlan(dbUnit.property.userId, "pqrs"),
    ]);
    if (dbAdmin) {
      const { epaycoPKey, ...resto } = dbAdmin;
      admin = { ...resto, tienePKey: Boolean(epaycoPKey) };
    }
    announcements = dbAnnouncements;
    // Solo se listan los documentos que el portal sabe servir: el enlace de uno cuyo archivo no es de esta copropiedad daría 404.
    documents = dbDocuments.filter((d) => blobEsDeLaCopropiedad(d.url, dbUnit.propertyId, dbUnit.property.userId));

    carteraConDatos = dbUnit.charges.length > 0 || dbUnit.payments.length > 0;
    const paymentsTotal = dbUnit.payments.reduce((s, p) => s + p.amount, 0);
    summary = computeUnitSummary(dbUnit.charges, paymentsTotal, new Date());
    movements = [
      ...dbUnit.charges.map((c) => ({ date: c.dueDate, concept: c.concept, charge: c.amount, payment: null })),
      ...dbUnit.payments.map((p) => ({ date: p.receivedAt, concept: "Pago recibido", charge: null, payment: p.amount })),
    ]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 12);
  }

  const accent =
    admin?.brandColor && /^#[0-9a-fA-F]{6}$/.test(admin.brandColor) ? admin.brandColor : "#7c3aed";
  const issuer = admin?.company || admin?.name || "Administración";
  const owes = summary.balance > 0;
  // Con las llaves a medias la API rechaza el cobro: el botón solo llevaría al residente a un error.
  const payEnabled = owes && !!admin?.epaycoPublicKey && !!admin.epaycoPCustId && !!admin.tienePKey;
  // Host shown in the footer so the resident knows where to recover the link.
  const issuerHost = (process.env.NEXT_PUBLIC_APP_URL || "")
    .replace(/^https?:\/\//, "")
    .replace(/\/$/, "") || "esta misma dirección";
  const waHref = waLink(unit.property.whatsapp, residentToAdminMessage(unit.property.name, unit.label));

  const cardStyle: React.CSSProperties = {
    background: "#fff",
    borderRadius: 18,
    boxShadow: "0 1px 2px rgba(16,24,40,0.04), 0 10px 28px -14px rgba(16,24,40,0.18)",
    border: "1px solid #ededf1",
    overflow: "hidden",
  };
  const sectionTitle: React.CSSProperties = {
    fontSize: 12,
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    color: "#6b7280",
    display: "flex",
    alignItems: "center",
    gap: 8,
    margin: "0 0 12px",
  };

  return (
    <div style={{ minHeight: "100vh", background: "#f4f4f5", fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif", color: "#1f2937" }}>
      {/* Header */}
      <div style={{ background: `linear-gradient(160deg, ${accent} 0%, ${accent}e0 55%, ${accent}bb 100%)`, padding: "30px 20px 26px", color: "#fff", boxShadow: "0 12px 32px -18px rgba(16,24,40,0.5)" }}>
        <div style={{ maxWidth: 640, margin: "0 auto" }}>
          {admin?.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={admin.logoUrl} alt={issuer} style={{ maxHeight: 40, maxWidth: 180, marginBottom: 12 }} />
          ) : (
            <p style={{ fontSize: 16, fontWeight: 800, margin: "0 0 4px" }}>{issuer}</p>
          )}
          <p style={{ fontSize: 13, opacity: 0.9, margin: 0 }}>
            {unit.property.name}
            {unit.property.city ? ` · ${unit.property.city}` : ""}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14 }}>
            <div style={{ width: 42, height: 42, borderRadius: 13, background: "rgba(255,255,255,0.22)", border: "1px solid rgba(255,255,255,0.28)", backdropFilter: "blur(6px)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Home style={{ width: 20, height: 20 }} />
            </div>
            <div>
              <p style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>{unit.label}</p>
              {unit.residentName && <p style={{ fontSize: 13, opacity: 0.9, margin: 0 }}>{unit.residentName}</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="ui-stagger" style={{ maxWidth: 640, margin: "0 auto", padding: "20px 16px 48px", display: "flex", flexDirection: "column", gap: 16 }}>
        {/* Estado de cuenta — pausado junto con Cartera en el panel del
            administrador (ver src/lib/feature-flags.ts). Mostrar un saldo que
            nadie puede gestionar del otro lado sería peor que no mostrarlo. */}
        {!carteraAbierta ? (
          <div style={cardStyle}>
            <div style={{ padding: "18px 20px" }}>
              <p style={{ ...sectionTitle, margin: "0 0 6px" }}>
                <Wallet style={{ width: 14, height: 14 }} />
                Estado de cuenta
              </p>
              <p style={{ fontSize: 14, fontWeight: 600, margin: 0, color: "#4b5563", display: "flex", alignItems: "center", gap: 6 }}>
                <Sparkles style={{ width: 14, height: 14, color: accent }} />
                Muy pronto
              </p>
              <p style={{ fontSize: 12.5, color: "#9ca3af", margin: "4px 0 0", lineHeight: 1.5 }}>
                La consulta de saldo y el pago en línea estarán disponibles aquí próximamente.
              </p>
            </div>
          </div>
        ) : !carteraConDatos ? (
          <div style={cardStyle}>
            <div style={{ padding: "18px 20px" }}>
              <p style={{ ...sectionTitle, margin: "0 0 6px" }}>
                <Wallet style={{ width: 14, height: 14 }} />
                Estado de cuenta
              </p>
              <p style={{ fontSize: 13, color: "#4b5563", margin: 0, lineHeight: 1.5 }}>
                Tu unidad todavía no tiene cobros ni pagos registrados aquí. Consulta tu estado de cuenta con la administración.
              </p>
            </div>
          </div>
        ) : (
          <div style={cardStyle}>
            <div style={{ padding: "18px 20px", background: owes ? "#fef2f2" : "#f0fdf4", borderBottom: "1px solid #ececef" }}>
              <p style={{ ...sectionTitle, margin: "0 0 6px", color: owes ? "#b91c1c" : "#15803d" }}>
                <Wallet style={{ width: 14, height: 14 }} />
                Estado de cuenta
              </p>
              <p className="ui-count" style={{ fontSize: 30, fontWeight: 800, margin: 0, letterSpacing: "-0.02em", color: owes ? "#b91c1c" : "#15803d" }}>
                {summary.balance === 0 ? "Al día" : summary.balance < 0 ? `${fmtCOP(-summary.balance)} a favor` : fmtCOP(summary.balance)}
              </p>
              {owes ? (
                <p style={{ fontSize: 13, color: "#b91c1c", margin: "4px 0 0" }}>
                  Saldo pendiente
                  {summary.overdueAmount > 0 ? ` · ${fmtCOP(summary.overdueAmount)} en mora (${summary.overdueDays} días)` : ""}
                </p>
              ) : (
                <p style={{ fontSize: 13, color: "#15803d", margin: "4px 0 0", display: "flex", alignItems: "center", gap: 4 }}>
                  <CheckCircle2 style={{ width: 14, height: 14 }} /> No tienes saldos pendientes
                </p>
              )}
              {payEnabled && (
                <div style={{ marginTop: 14 }}>
                  <PortalPay token={token} balanceText={fmtCOP(summary.balance)} pruebas={admin?.epaycoTest ?? true} />
                </div>
              )}
            </div>
            {movements.length > 0 && (
              <div>
                {movements.map((m, i) => (
                  <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "11px 20px", borderBottom: i < movements.length - 1 ? "1px solid #f3f4f6" : "none" }}>
                    <span style={{ fontSize: 11, color: "#9ca3af", minWidth: 54, fontVariantNumeric: "tabular-nums" }}>{fecha(m.date)}</span>
                    <span style={{ flex: 1, fontSize: 13.5 }}>{m.concept}</span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, whiteSpace: "nowrap", color: m.payment ? "#15803d" : "#b45309" }}>
                      {m.payment ? `− ${fmtCOP(m.payment)}` : `+ ${fmtCOP(m.charge || 0)}`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* WhatsApp — contactar a la administración (llega identificado por unidad) */}
        {waHref && (
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="ui-press"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              background: "#25D366",
              color: "#fff",
              borderRadius: 14,
              padding: "14px 20px",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: 15,
              boxShadow: "0 4px 16px -4px rgba(37,211,102,0.5)",
            }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
              <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.71.306 1.263.489 1.694.625.712.227 1.36.195 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.29.173-1.414-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.002-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.548 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413" />
            </svg>
            Escríbenos por WhatsApp
          </a>
        )}

        {/* Comunicados */}
        {announcements.length > 0 && (
          <div>
            <p style={sectionTitle}>
              <Megaphone style={{ width: 14, height: 14 }} />
              Comunicados
            </p>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {announcements.map((a) => (
                <div key={a.id} style={{ ...cardStyle, padding: "14px 18px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline" }}>
                    <p style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>{a.subject}</p>
                    <span style={{ fontSize: 11, color: "#9ca3af", whiteSpace: "nowrap" }}>{fecha(a.sentAt || a.createdAt)}</span>
                  </div>
                  <p style={{ fontSize: 13, color: "#4b5563", lineHeight: 1.6, margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{a.content}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Asistente del reglamento (solo si hay documentos cargados) */}
        {documents.length > 0 && <PortalAssistant token={token} accent={accent} />}

        {/* PQRS — pausado junto con el resto de PQRS (ver feature-flags.ts).
            Dejar el formulario activo enviaría solicitudes a una bandeja que
            hoy nadie revisa. */}
        {!pqrsAbierta ? (
          <div style={cardStyle}>
            <div style={{ padding: "18px 20px", display: "flex", alignItems: "center", gap: 10 }}>
              <Sparkles style={{ width: 16, height: 16, color: accent, flexShrink: 0 }} />
              <div>
                <p style={{ fontSize: 14, fontWeight: 600, margin: 0, color: "#1f2937" }}>
                  Peticiones, quejas y reclamos — muy pronto
                </p>
                <p style={{ fontSize: 12.5, color: "#9ca3af", margin: "2px 0 0" }}>
                  {waHref ? "Mientras tanto, escríbenos por WhatsApp." : "Mientras tanto, comunícate directamente con la administración."}
                </p>
              </div>
            </div>
          </div>
        ) : (
          <PortalPqrs token={token} accent={accent} recibe={pqrsRecibe} />
        )}

        {/* Documentos */}
        {documents.length > 0 && (
          <div>
            <p style={sectionTitle}>
              <FileText style={{ width: 14, height: 14 }} />
              Documentos
            </p>
            <div style={cardStyle}>
              {documents.map((d, i) => (
                <a
                  key={d.id}
                  // Los documentos viven en Blob privado: enlazar su URL
                  // directamente hacía que «Abrir» no descargara nada. Se
                  // sirven por un proxy que valida el enlace del portal. En
                  // demo la url ya es relativa y funciona tal cual.
                  href={d.url.startsWith("/") ? d.url : `/api/portal/doc?token=${encodeURIComponent(token)}&id=${encodeURIComponent(d.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ui-row" style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 18px", borderBottom: i < documents.length - 1 ? "1px solid #f3f4f6" : "none", textDecoration: "none", color: "#1f2937" }}
                >
                  <FileText style={{ width: 16, height: 16, color: accent, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13.5, fontWeight: 500, margin: 0 }}>{d.name}</p>
                    <p style={{ fontSize: 11, color: "#9ca3af", margin: 0 }}>{DOC_LABELS[d.type] || "Documento"}</p>
                  </div>
                  <span style={{ fontSize: 12, color: accent, fontWeight: 600 }}>Abrir</span>
                </a>
              ))}
            </div>
          </div>
        )}

        {/* Footer */}
        <p style={{ fontSize: 11, color: "#9ca3af", textAlign: "center", margin: "8px 0 0", lineHeight: 1.6 }}>
          Portal de {unit.property.name} · administrado por {issuer}.<br />
          Este enlace es personal de tu unidad — no lo compartas. Guárdalo en tus favoritos.<br />
          ¿Lo pierdes? Recupéralo en <strong>{`${issuerHost}/portal`}</strong>
        </p>
        <p style={{ fontSize: 10, color: "#c4c4c8", textAlign: "center", margin: 0, letterSpacing: "0.08em", textTransform: "uppercase" }}>
          Con tecnología SOPH.IA
        </p>
      </div>
    </div>
  );
}
