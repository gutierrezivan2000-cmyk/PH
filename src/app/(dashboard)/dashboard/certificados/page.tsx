"use client";

import { useState } from "react";
import { Ban, BadgeCheck, Check, CircleCheck, Clock, Home, Link2, Printer, X, type LucideIcon } from "lucide-react";
import { estaVencido, hoyEnBogota, vigenciaPorDefecto } from "@/lib/certificados";
import { Header } from "@/components/dashboard/Header";
import { ComingSoon } from "@/components/dashboard/ComingSoon";
import { useModulos } from "@/components/dashboard/useModulos";
import { FalloDeCarga } from "@/components/dashboard/FalloDeCarga";
import { accionDe, falloDe } from "@/components/dashboard/carga";
import { useCopropiedades } from "@/components/dashboard/useCopropiedades";
import { useDatos } from "@/components/dashboard/useDatos";
import {
  Aviso,
  Boton,
  BotonFila,
  CabeceraPieza,
  Campo,
  Categoria,
  Entrada,
  Casilla,
  Esqueleto,
  Etiqueta,
  Loseta,
  Modal,
  OpcionFila,
  OpcionesFila,
  Pagina,
  Panel,
  PestanasUnidas,
  Pieza,
  Selector,
  Vacio,
  unir,
  type AccionAviso,
  type Tono,
} from "@/components/kit";

interface Unit {
  id: string;
  label: string;
  residentName: string | null;
}

interface Certificate {
  id: string;
  type: string;
  recipientName: string;
  unitLabel: string;
  status: string;
  verifyCode: string;
  createdAt: string;
  meta?: { validUntil?: string } | null;
  property?: { name: string };
}

const TYPE_LABELS: Record<string, string> = {
  paz_y_salvo: "Paz y Salvo",
  residencia: "Residencia",
};

/** Cada tipo con su icono y color: paz y salvo ✓ verde · residencia 🏠 celeste. */
const TYPE_META: Record<string, { icono: LucideIcon; tono: Tono; detalle: string }> = {
  paz_y_salvo: { icono: CircleCheck, tono: "green", detalle: "Certifica que la unidad está al día en la fecha en que lo expides." },
  residencia: { icono: Home, tono: "sky", detalle: "Constancia de que el titular reside en la unidad." },
};

/* Estilos locales: formulario de expedición, avisos posteriores y lista de certificados. */
const CSS_CERTIFICADOS = `
.ce-pest { margin: 0 0 22px; }
.ce-form { margin: 0 0 24px; }
.ce-campos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 20px; align-items: start; margin-top: 22px; }
.ce-campos > .ancho { grid-column: 1 / -1; }
.ce-campos .k-fld { margin-bottom: 18px; }
.ce-mas { margin-top: 8px; display: grid; gap: 8px; }
.ce-ok { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin: 0 0 20px; padding: 14px 18px; border-radius: 22px; background: var(--c-green-soft); border: 1.5px solid var(--c-green-line); }
.ce-ok > span { flex: 1 1 220px; font-size: 15.5px; font-weight: 800; }
.ce-lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.ce-item { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; padding: 16px 20px; border-radius: 24px; background: var(--surface-1); border: 1px solid var(--line); box-shadow: var(--sh-1); }
.ce-item.revocado { background: transparent; box-shadow: none; border-style: dashed; border-color: var(--line-strong); }
.ce-item > .t { flex: 1 1 220px; min-width: 0; }
.ce-item > .t b { display: block; font-size: 16.5px; font-weight: 800; line-height: 1.3; overflow-wrap: anywhere; }
.ce-item.revocado > .t b { color: var(--ink-3); text-decoration: line-through; }
.ce-item > .t small { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; margin-top: 4px; font-size: 13.5px; color: var(--ink-3); }
.ce-item > .t small .cod { font-weight: 800; color: var(--ink-2); letter-spacing: .03em; }
.ce-item > .acc { display: flex; flex-wrap: wrap; gap: 8px; }
.ce-item > .acc > .k-bt { margin-left: 0; }
@media (max-width: 860px) {
  .ce-campos { grid-template-columns: minmax(0, 1fr); }
  .ce-item { padding: 14px; }
  .ce-item > .acc { width: 100%; }
}
`;

function CertificadosPage() {
  const { propiedades: properties, cargando: loading, fallo: falloPropiedades, propiedadId: propertyId, elegir, reintentar } = useCopropiedades();
  const expedidos = useDatos<{ certificates?: Certificate[] }>(propertyId ? `/api/certificates?propertyId=${propertyId}` : null);
  const directorio = useDatos<Unit[]>(propertyId ? `/api/properties/${propertyId}/units` : null);
  const certs = expedidos.datos?.certificates ?? [];
  const units = Array.isArray(directorio.datos) ? directorio.datos : [];
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ texto: string; accion?: AccionAviso } | null>(null);
  const [issuedId, setIssuedId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  // Certificado que se va a revocar (confirmación en un <Modal>, antes window.confirm).
  const [porRevocar, setPorRevocar] = useState<Certificate | null>(null);

  // Form
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<"paz_y_salvo" | "residencia">("paz_y_salvo");
  const [unitId, setUnitId] = useState("");
  const [unitLabel, setUnitLabel] = useState("");
  const [recipientName, setRecipientName] = useState("");
  const [recipientDocument, setRecipientDocument] = useState("");
  const [validUntil, setValidUntil] = useState(() => vigenciaPorDefecto("paz_y_salvo"));
  const [residesSince, setResidesSince] = useState("");
  const [note, setNote] = useState("");
  const [creating, setCreating] = useState(false);
  // Sin unidad del directorio no hay cartera que consultar: quien emite el paz y salvo declara que verificó que está al día.
  const [confirmaAlDia, setConfirmaAlDia] = useState(false);
  // La unidad está en el directorio pero su cartera no está en uso: el servidor pide la misma declaración.
  const [sinCartera, setSinCartera] = useState(false);
  // Revocar es definitivo y pide un motivo.
  const [motivoRevocacion, setMotivoRevocacion] = useState("");
  const [formError, setFormError] = useState("");
  const [formAccion, setFormAccion] = useState<AccionAviso | undefined>();

  function elegirPropiedad(id: string) {
    elegir(id);
    // Reset per-property form state so a stale unit from the previous
    // property can never leak into a certificate for the new one.
    setUnitId("");
    setUnitLabel("");
    setSinCartera(false);
    setConfirmaAlDia(false);
    setIssuedId(null);
    setNotice("");
    setActionError(null);
  }

  async function createCert(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setFormAccion(undefined);
    setNotice("");
    setIssuedId(null);
    if (!recipientName.trim() || (!unitId && !unitLabel.trim())) {
      setFormError("Indica la unidad y el nombre del titular.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId,
          type,
          unitId: unitId || undefined,
          // When a directory unit is selected, never send the free-text label —
          // the server resolves the label from the unit itself.
          unitLabel: unitId ? undefined : unitLabel.trim() || undefined,
          recipientName,
          recipientDocument: recipientDocument.trim() || undefined,
          validUntil: type === "paz_y_salvo" ? validUntil || undefined : undefined,
          residesSince: type === "residencia" ? residesSince.trim() || undefined : undefined,
          note: note.trim() || undefined,
          confirmaAlDia: type === "paz_y_salvo" && (!unitId || sinCartera) ? confirmaAlDia : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.code === "falta_confirmacion" && unitId) setSinCartera(true);
        setFormError(data.error || "No se pudo expedir el certificado.");
        setFormAccion(accionDe(falloDe(res.status, data)));
        return;
      }
      // Open the print view as close to the click as possible — popup blockers
      // (Safari especially) may still block it, so keep a fallback link.
      let opened = false;
      if (data.id) {
        opened = !!window.open(`/certificados/${data.id}/imprimir`, "_blank");
      }
      setRecipientName("");
      setRecipientDocument("");
      setNote("");
      setResidesSince("");
      setUnitId("");
      setUnitLabel("");
      setValidUntil(vigenciaPorDefecto("paz_y_salvo"));
      setConfirmaAlDia(false);
      setSinCartera(false);
      setShowForm(false);
      if (data.demo) {
        setNotice("Modo demo: el certificado se generó pero no se guarda ni se imprime en la demo.");
      } else if (data.id && !opened) {
        setIssuedId(data.id);
      }
      expedidos.recargar();
    } catch {
      setFormError("Error de red. Intenta de nuevo.");
    } finally {
      setCreating(false);
    }
  }

  // Revocar cambia al instante la página pública de verificación a «REVOCADO»: la
  // dirección destructiva pide confirmación en un <Modal> (porRevocar) antes de llegar aquí.
  async function toggleRevoke(cert: Certificate, motivo: string) {
    setActionError(null);
    setBusyId(cert.id);
    try {
      const res = await fetch("/api/certificates", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: cert.id,
          action: "revoke",
          reason: motivo,
        }),
      });
      if (res.ok) {
        expedidos.recargar();
      } else {
        const d = await res.json().catch(() => ({}));
        setActionError({ texto: d.error || "No se pudo revocar el certificado. Intenta de nuevo.", accion: accionDe(falloDe(res.status, d)) });
      }
    } catch {
      setActionError({ texto: "Error de red. Intenta de nuevo." });
    } finally {
      setBusyId(null);
    }
  }

  async function copyVerifyLink(cert: Certificate) {
    const url = `${window.location.origin}/verificar/${cert.verifyCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(cert.id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      // clipboard unavailable
    }
  }

  const botonExpedir = showForm ? (
    <Boton variante="secundario" icono={X} onClick={() => setShowForm(false)}>Cancelar</Boton>
  ) : (
    <Boton flecha="crea" onClick={() => setShowForm(true)} disabled={properties.length === 0}>Expedir certificado</Boton>
  );

  return (
    <div>
      <style href="k-certificados-local" precedence="default">
        {CSS_CERTIFICADOS}
      </style>
      <Header
        title="Certificados"
        subtitle="Paz y salvos y constancias con verificación QR"
      />
      <Pagina>
        <Pieza>
          <CabeceraPieza
            titulo="Certificados"
            subtitulo="Paz y salvos y constancias con verificación QR"
            acciones={!loading && properties.length > 0 ? botonExpedir : undefined}
          />

          {loading && <Esqueleto variante="completo" filas={3} etiquetaAccesible="Cargando certificados…" />}

          {falloPropiedades && <FalloDeCarga fallo={falloPropiedades} titulo="No pudimos cargar tus copropiedades." alReintentar={reintentar} />}

          {!loading && !falloPropiedades && properties.length === 0 && (
            <Vacio
              titulo="Crea una propiedad primero para expedir certificados."
              texto="Cada certificado se expide a nombre de una unidad de tu copropiedad."
              acciones={<Boton href="/dashboard/propiedades" flecha="crea">Agregar propiedad</Boton>}
            />
          )}

          {!loading && properties.length > 0 && (
            <>
              <PestanasUnidas
                className="ce-pest"
                etiquetaAccesible="Copropiedad"
                valor={propertyId}
                alCambiar={elegirPropiedad}
                items={properties.map((p) => ({ id: p.id, etiqueta: p.name }))}
              />

              {/* Formulario de expedición */}
              {showForm && (
                <form onSubmit={createCert} className="ce-form">
                  <Panel titulo="Expedir certificado" titular icono={BadgeCheck} tono="teal" nivel={2}>
                    <OpcionesFila etiquetaAccesible="Tipo de certificado">
                      {(["paz_y_salvo", "residencia"] as const).map((t) => (
                        <OpcionFila
                          key={t}
                          name="ce-tipo"
                          value={t}
                          icono={TYPE_META[t].icono}
                          tono={TYPE_META[t].tono}
                          etiqueta={TYPE_LABELS[t]}
                          detalle={TYPE_META[t].detalle}
                          checked={type === t}
                          onChange={() => setType(t)}
                        />
                      ))}
                    </OpcionesFila>

                    {/* Sin el directorio, escribir la unidad a mano sigue sirviendo: el servidor la busca y revisa su cartera. */}
                    {directorio.fallo && <FalloDeCarga enLinea fallo={directorio.fallo} titulo="No pudimos cargar el directorio de unidades." alReintentar={directorio.reintentar} />}

                    <div className="ce-campos">
                      <Campo id="ce-unidad" etiqueta="Unidad">
                        {units.length > 0 ? (
                          <Selector
                            id="ce-unidad"
                            value={unitId}
                            onChange={(e) => {
                              const v = e.target.value;
                              setUnitId(v);
                              setSinCartera(false);
                              setConfirmaAlDia(false);
                              // Clear any stale free-text label so it can never
                              // override the selected directory unit.
                              if (v) setUnitLabel("");
                            }}
                          >
                            <option value="">Escribir manualmente…</option>
                            {units.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.label}
                                {u.residentName ? ` — ${u.residentName}` : ""}
                              </option>
                            ))}
                          </Selector>
                        ) : (
                          <Entrada
                            id="ce-unidad"
                            value={unitLabel}
                            onChange={(e) => setUnitLabel(e.target.value)}
                            placeholder="Ej: Apto 502"
                            maxLength={60}
                          />
                        )}
                        {units.length > 0 && !unitId && (
                          <div className="ce-mas">
                            <Entrada
                              aria-label="Nombre de la unidad, escrito a mano"
                              value={unitLabel}
                              onChange={(e) => setUnitLabel(e.target.value)}
                              placeholder="Ej: Apto 502"
                              maxLength={60}
                            />
                          </div>
                        )}
                      </Campo>
                      <Campo id="ce-titular" etiqueta="Titular">
                        <Entrada
                          id="ce-titular"
                          value={recipientName}
                          onChange={(e) => setRecipientName(e.target.value)}
                          placeholder="Nombre completo"
                          maxLength={120}
                        />
                      </Campo>
                      <Campo id="ce-documento" etiqueta="Documento" opcional>
                        <Entrada
                          id="ce-documento"
                          value={recipientDocument}
                          onChange={(e) => setRecipientDocument(e.target.value)}
                          placeholder="C.C. 1.234.567.890"
                          maxLength={30}
                        />
                      </Campo>
                      {type === "paz_y_salvo" && (
                        unitId && !sinCartera ? (
                          <p className="k-apoyo">
                            Al expedir, se verifica la cartera de la unidad: si tiene valores vencidos sin pagar, no se emite el paz y salvo.
                          </p>
                        ) : (
                          <Casilla
                            checked={confirmaAlDia}
                            onChange={(e) => setConfirmaAlDia(e.target.checked)}
                            etiqueta="Verifiqué que la unidad está al día"
                            detalle={
                              sinCartera
                                ? "Esta unidad no tiene cobros recientes en Cartera, así que el sistema no puede verificarlo. Tú respondes por esta afirmación."
                                : "Esta unidad no está en el directorio, así que no hay cartera para verificar. Tú respondes por esta afirmación."
                            }
                          />
                        )
                      )}
                      {type === "paz_y_salvo" ? (
                        <Campo id="ce-hasta" etiqueta="Válido hasta">
                          <Entrada id="ce-hasta" type="date" min={hoyEnBogota()} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
                        </Campo>
                      ) : (
                        <Campo id="ce-desde" etiqueta="Reside desde" opcional>
                          <Entrada
                            id="ce-desde"
                            value={residesSince}
                            onChange={(e) => setResidesSince(e.target.value)}
                            placeholder="Ej: enero de 2023"
                            maxLength={100}
                          />
                        </Campo>
                      )}
                      <Campo id="ce-nota" etiqueta="Nota adicional" opcional className="ancho">
                        <Entrada
                          id="ce-nota"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Texto adicional que aparecerá en el documento"
                          maxLength={600}
                        />
                      </Campo>
                    </div>

                    {formError && !formAccion && <p className="k-err" role="alert" style={{ margin: "0 0 14px" }}>{formError}</p>}
                    {formError && formAccion && (
                      <div style={{ marginBottom: 14 }}>
                        <Aviso enLinea tipo="error" titulo={formError} accion={formAccion} />
                      </div>
                    )}

                    <Boton type="submit" icono={BadgeCheck} tono="teal" cargando={creating} textoCargando="Expidiendo…">
                      Expedir y abrir para imprimir
                    </Boton>
                  </Panel>
                </form>
              )}

              {/* Avisos posteriores a expedir */}
              {notice && (
                <div style={{ marginBottom: 20 }}>
                  <Aviso enLinea tipo="aviso" titulo={notice} />
                </div>
              )}
              {issuedId && (
                <div className="ce-ok">
                  <Loseta icono={CircleCheck} tono="green" tam={36} />
                  <span>Certificado expedido correctamente.</span>
                  <Boton href={`/certificados/${issuedId}/imprimir`} nuevaPestana icono={Printer} tono="green" tam={40}>
                    Abrir para imprimir
                  </Boton>
                </div>
              )}
              {actionError && (
                <div style={{ marginBottom: 16 }}>
                  <Aviso enLinea tipo="error" titulo={actionError.texto} accion={actionError.accion} />
                </div>
              )}

              {/* Lista */}
              {expedidos.cargando && <Esqueleto variante="tabla" filas={3} etiquetaAccesible="Cargando certificados…" />}
              {expedidos.fallo && <FalloDeCarga enLinea={Boolean(expedidos.datos)} fallo={expedidos.fallo} titulo="No pudimos cargar los certificados." alReintentar={expedidos.reintentar} />}
              {!expedidos.datos ? null : certs.length === 0 ? (
                <Vacio
                  titulo="Aún no has expedido certificados en esta propiedad"
                  texto="Cada certificado incluye un código QR público de verificación anti-fraude."
                  acciones={!showForm ? <Boton flecha="crea" onClick={() => setShowForm(true)}>Expedir certificado</Boton> : undefined}
                />
              ) : (
                <ul className="ce-lista" aria-label="Certificados expedidos">
                  {certs.map((c) => {
                    const revoked = c.status !== "valid";
                    const meta = TYPE_META[c.type];
                    return (
                      <li key={c.id} className={unir("ce-item", revoked && "revocado")}>
                        <Loseta
                          icono={revoked ? Ban : meta?.icono ?? BadgeCheck}
                          tono={revoked ? "red" : meta?.tono ?? "teal"}
                          suave={revoked}
                        />
                        <div className="t">
                          <b>{c.unitLabel} · {c.recipientName}</b>
                          <small>
                            <Categoria tono={meta?.tono ?? "slate"}>{TYPE_LABELS[c.type] || c.type}</Categoria>
                            <span>
                              {new Date(c.createdAt).toLocaleDateString("es-CO", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                            <span className="cod">{c.verifyCode}</span>
                            {revoked ? (
                              <Etiqueta icono={Ban} tono="red">Revocado</Etiqueta>
                            ) : estaVencido(c.meta?.validUntil) ? (
                              <Etiqueta icono={Clock} tono="amber">Vencido</Etiqueta>
                            ) : (
                              <Etiqueta icono={CircleCheck} tono="green">Vigente</Etiqueta>
                            )}
                          </small>
                        </div>
                        <div className="acc">
                          <BotonFila href={`/certificados/${c.id}/imprimir`} nuevaPestana icono={Printer} tono="slate" title="Imprimir / PDF">
                            Imprimir
                          </BotonFila>
                          <BotonFila
                            onClick={() => copyVerifyLink(c)}
                            icono={copied === c.id ? Check : Link2}
                            tono={copied === c.id ? "green" : "blue"}
                            title="Copiar enlace de verificación"
                          >
                            {copied === c.id ? "Copiado" : "Copiar enlace"}
                          </BotonFila>
                          {revoked ? null : (
                            <BotonFila
                              onClick={() => { setMotivoRevocacion(""); setPorRevocar(c); }}
                              disabled={busyId === c.id}
                              icono={Ban}
                              tono="red"
                            >
                              {busyId === c.id ? "Guardando…" : "Revocar"}
                            </BotonFila>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </Pieza>
      </Pagina>

      <Modal
        abierto={!!porRevocar}
        alCerrar={() => setPorRevocar(null)}
        titulo={`¿Revocar el certificado de ${porRevocar?.recipientName ?? ""} (${porRevocar?.unitLabel ?? ""})?`}
        acciones={
          <>
            <Boton variante="secundario" onClick={() => setPorRevocar(null)}>Cancelar</Boton>
            <Boton
              variante="peligro"
              lleno
              icono={Ban}
              disabled={motivoRevocacion.trim().length < 8}
              onClick={() => {
                const c = porRevocar;
                setPorRevocar(null);
                if (c) void toggleRevoke(c, motivoRevocacion);
              }}
            >
              Revocar certificado
            </Boton>
          </>
        }
      >
        <p>El enlace público de verificación mostrará «Documento REVOCADO». La revocación es definitiva: si fue un error, expide un certificado nuevo.</p>
        <Campo id="ce-motivo" etiqueta="Motivo (queda registrado)">
          <Entrada
            id="ce-motivo"
            value={motivoRevocacion}
            onChange={(e) => setMotivoRevocacion(e.target.value)}
            placeholder="Ej.: se expidió a la unidad equivocada"
            maxLength={300}
          />
        </Campo>
      </Modal>
    </div>
  );
}

/**
 * Envoltorio del gate. La comprobación va en un componente SIN hooks para que
 * CertificadosPage no llegue a montarse cuando la función está pausada: con el
 * early-return dentro, sus useEffect ya habían disparado las peticiones de
 * carga y se descargaban datos que nadie iba a ver.
 */
export default function CertificadosRoute() {
  const { visible } = useModulos();
  if (!visible("certificados")) {
    return (
      <div>
        <Header title="Certificados" subtitle="Paz y salvos y constancias con verificación QR" />
        <ComingSoon
          icon={BadgeCheck}
          title="Certificados"
          description="La expedición de paz y salvos y constancias con verificación QR vuelve pronto — la estamos afinando antes de activarla."
        />
      </div>
    );
  }
  return <CertificadosPage />;
}
