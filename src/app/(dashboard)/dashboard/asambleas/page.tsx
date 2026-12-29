"use client";

import { useState } from "react";
import {
  Ban, CalendarDays, CircleCheck, Clock, FileCheck2, Gavel, Landmark, MailCheck, Printer, RotateCcw, Send, X, Zap,
  Check, type LucideIcon,
} from "lucide-react";
import { Header } from "@/components/dashboard/Header";
import { ComingSoon } from "@/components/dashboard/ComingSoon";
import { useModulos } from "@/components/dashboard/useModulos";
import { FalloDeCarga } from "@/components/dashboard/FalloDeCarga";
import { accionDe, falloDe } from "@/components/dashboard/carga";
import { useCopropiedades } from "@/components/dashboard/useCopropiedades";
import { useDatos } from "@/components/dashboard/useDatos";
import { evaluarAntelacion, terminosDeLaAsamblea } from "@/lib/compliance";
import { correoDeConvocatoria, instanteDeFormulario } from "@/lib/convocatoria";
import { fechaEnBogota } from "@/lib/dias-habiles";
import {
  AreaTexto,
  Aviso,
  Boton,
  BotonFila,
  CabeceraPieza,
  Campo,
  Categoria,
  Entrada,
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

interface Assembly {
  id: string;
  /** De qué copropiedad es: a esa se le envía la convocatoria, sin importar cuál esté elegida arriba. */
  propertyId: string;
  type: string;
  date: string;
  modality: string;
  location: string | null;
  agenda: string[];
  status: string;
  convokedAt: string | null;
  actaReadyAt: string | null;
  property?: { name: string };
}

/** Cada tipo de asamblea con su icono y color: ordinaria 📅 violeta · extraordinaria ⚡ ámbar. */
const TIPO_META: Record<string, { label: string; icono: LucideIcon; tono: Tono; detalle: string }> = {
  ordinaria: { label: "Ordinaria", icono: CalendarDays, tono: "violet", detalle: "La reunión anual de copropietarios." },
  extraordinaria: { label: "Extraordinaria", icono: Zap, tono: "amber", detalle: "Para asuntos urgentes que no pueden esperar a la reunión anual." },
};

const DEFAULT_AGENDA_ORD = [
  "Verificación del quórum",
  "Elección de presidente y secretario de la asamblea",
  "Lectura y aprobación del orden del día",
  "Informe de gestión de la administración",
  "Estados financieros y ejecución presupuestal",
  "Aprobación del presupuesto y cuota de administración",
  "Elección del consejo de administración",
  "Proposiciones y varios",
];

/** Lo que este módulo hace y lo que no: se dice siempre, para que nadie cuente con una votación que no existe. */
const QUE_HACE =
  "Aquí preparas y envías la convocatoria, y vigilas los términos del acta y de la impugnación. No lleva asistencia, poderes, quórum ni votación electrónica: eso se verifica en la asamblea y queda en el acta.";

function fmtDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-CO", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Bogota",
  });
}

/** AAAA-MM-DD → «24 abr 2026». */
function fmtShort(fecha: string): string {
  return new Date(`${fecha}T12:00:00-05:00`).toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric", timeZone: "America/Bogota" });
}

/* Estilos locales: formulario de convocatoria, avisos posteriores y lista de asambleas. */
const CSS_ASAMBLEAS = `
.as-pest { margin: 0 0 22px; }
.as-form { margin: 0 0 24px; }
.as-campos { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 20px; align-items: start; margin-top: 22px; }
.as-campos > .ancho { grid-column: 1 / -1; }
.as-campos .k-fld { margin-bottom: 18px; }
.as-ok { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; margin: 0 0 20px; padding: 14px 18px; border-radius: 22px; background: var(--c-green-soft); border: 1.5px solid var(--c-green-line); }
.as-ok > span { flex: 1 1 220px; font-size: 15.5px; font-weight: 800; }
.as-lista { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
.as-item { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 4px 16px; padding: 18px 20px; border-radius: 26px; background: var(--surface-1); border: 1px solid var(--line); box-shadow: var(--sh-1); }
.as-item.cancelada { background: transparent; box-shadow: none; border-style: dashed; border-color: var(--line-strong); }
.as-item > .ico { grid-row: 1 / span 3; }
.as-cab { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; min-width: 0; }
.as-cab h3 { flex: 1 1 240px; min-width: 0; margin: 0; font-size: 17px; font-weight: 800; letter-spacing: -.01em; line-height: 1.3; }
.as-item.cancelada h3 { color: var(--ink-3); text-decoration: line-through; }
.as-datos { margin: 0; font-size: 14.5px; line-height: 1.45; color: var(--ink-2); }
.as-enviada { margin: 0; display: flex; align-items: center; gap: 8px; font-size: 14.5px; font-weight: 700; color: var(--ok-text); }
.as-enviada svg { width: 17px; height: 17px; }
.as-acc { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; }
.as-acc .sep { flex: 1 1 auto; }
.as-acc > .k-bt { margin-left: 0; }
@media (max-width: 860px) {
  .as-campos { grid-template-columns: minmax(0, 1fr); }
  .as-item { grid-template-columns: minmax(0, 1fr); padding: 14px; }
  .as-item > .ico { display: none; }
}
`;

function AsambleasPage() {
  const { propiedades: properties, cargando: loading, fallo: falloPropiedades, propiedadId: propertyId, elegir, reintentar } = useCopropiedades();
  const asambleas = useDatos<{ assemblies?: Assembly[] }>(propertyId ? `/api/assemblies?propertyId=${propertyId}` : null);
  const assemblies = asambleas.datos?.assemblies ?? [];
  const nombreDe = (id: string) => properties.find((p) => p.id === id)?.name ?? "la copropiedad";
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{ texto: string; accion?: AccionAviso } | null>(null);
  const [sentOkId, setSentOkId] = useState<string | null>(null);
  const [sentOkText, setSentOkText] = useState("");
  const [notice, setNotice] = useState("");
  // Confirmaciones en un <Modal> (antes window.confirm): enviar por correo y cancelar la asamblea.
  const [porEnviar, setPorEnviar] = useState<Assembly | null>(null);
  const [porCancelar, setPorCancelar] = useState<Assembly | null>(null);

  // Form
  const [showForm, setShowForm] = useState(false);
  const [type, setType] = useState<"ordinaria" | "extraordinaria">("ordinaria");
  const [dateStr, setDateStr] = useState("");
  const [modality, setModality] = useState("presencial");
  const [location, setLocation] = useState("");
  const [agendaText, setAgendaText] = useState(DEFAULT_AGENDA_ORD.join("\n"));
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState("");
  const [formAccion, setFormAccion] = useState<AccionAviso | undefined>();
  const [createdId, setCreatedId] = useState<string | null>(null);

  function elegirPropiedad(id: string) {
    elegir(id);
    setActionError(null);
    setSentOkId(null);
    setNotice("");
    setCreatedId(null);
  }

  const cuando = instanteDeFormulario(dateStr);
  const antelacion = cuando ? evaluarAntelacion(type, fechaEnBogota(cuando), fechaEnBogota(new Date())) : null;

  async function createAssembly(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setFormAccion(undefined);
    setNotice("");
    setCreatedId(null);
    const agenda = agendaText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!cuando || agenda.length === 0) {
      setFormError("Indica fecha/hora y al menos un punto del orden del día.");
      return;
    }
    if (!location.trim()) {
      setFormError(modality === "virtual" ? "Indica el enlace de la reunión." : "Indica el lugar de la asamblea.");
      return;
    }
    setCreating(true);
    try {
      const res = await fetch("/api/assemblies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId,
          type,
          date: cuando.toISOString(),
          modality,
          location: location.trim() || undefined,
          agenda,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || "No se pudo crear la convocatoria.");
        setFormAccion(accionDe(falloDe(res.status, data)));
        return;
      }
      let opened = false;
      if (data.id) {
        opened = !!window.open(`/asambleas/${data.id}/convocatoria`, "_blank");
      }
      setShowForm(false);
      setDateStr("");
      setLocation("");
      if (data.demo) {
        setNotice("Modo demo: la convocatoria se generó pero no se guarda en la demo.");
      } else if (data.id && !opened) {
        setCreatedId(data.id);
      }
      asambleas.recargar();
    } catch {
      setFormError("Error de red. Intenta de nuevo.");
    } finally {
      setCreating(false);
    }
  }

  async function patch(id: string, action: string) {
    setActionError(null);
    setBusyId(id);
    try {
      const res = await fetch("/api/assemblies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, action }),
      });
      if (res.ok) {
        asambleas.recargar();
      } else {
        const d = await res.json().catch(() => ({}));
        setActionError({ texto: d.error || "No se pudo actualizar. Intenta de nuevo.", accion: accionDe(falloDe(res.status, d)) });
      }
    } catch {
      setActionError({ texto: "Error de red. Intenta de nuevo." });
    } finally {
      setBusyId(null);
    }
  }

  // La confirmación («consumirá parte de tu cuota mensual de correos») la pide el <Modal> (porEnviar).
  async function sendByEmail(a: Assembly) {
    setActionError(null);
    setSentOkId(null);
    setBusyId(a.id);
    try {
      const { asunto, contenido } = correoDeConvocatoria({ ...a, agenda: a.agenda || [] });

      const res = await fetch("/api/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          propertyId: a.propertyId,
          subject: asunto,
          content: contenido,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(
          res.status === 404 && !data.code
            ? { texto: "El envío por correo usa el módulo Comunicados, que no está abierto para tu cuenta. Imprime la convocatoria y entrégala por otro medio." }
            : { texto: data.error || "No se pudo enviar la convocatoria.", accion: accionDe(falloDe(res.status, data)) }
        );
        return;
      }
      const faltan = (data.totalSinSalir || 0) + (data.sinCorreo || 0);
      setSentOkId(a.id);
      setSentOkText(
        `Convocatoria enviada a ${data.sent} ${data.sent === 1 ? "correo" : "correos"}.` +
          (faltan > 0
            ? ` ${faltan} ${faltan === 1 ? "unidad quedó" : "unidades quedaron"} sin recibirla (sin correo o con el correo mal escrito): entrégasela por otro medio, porque la ley pide convocar a cada propietario.`
            : "")
      );
      const marca = await fetch("/api/assemblies", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: a.id, action: "mark_convoked" }),
      }).catch(() => null);
      if (!marca?.ok) setActionError({ texto: "La convocatoria salió por correo, pero no quedó marcada. Usa «Marcar enviada»; no la envíes otra vez." });
      asambleas.recargar();
    } catch {
      setActionError({ texto: "Se perdió la conexión mientras se enviaba. Puede que sí haya salido: revisa «Enviados» en Comunicados antes de repetirla." });
    } finally {
      setBusyId(null);
    }
  }

  const botonNueva = showForm ? (
    <Boton variante="secundario" icono={X} onClick={() => setShowForm(false)}>Cancelar</Boton>
  ) : (
    <Boton flecha="crea" onClick={() => setShowForm(true)}>Nueva convocatoria</Boton>
  );

  return (
    <div>
      <style href="k-asambleas-local" precedence="default">
        {CSS_ASAMBLEAS}
      </style>
      <Header
        title="Asambleas"
        subtitle="Convocatorias y control de términos legales (Ley 675)"
      />
      <Pagina>
        <Pieza>
          <CabeceraPieza
            titulo="Asambleas"
            subtitulo="Convocatorias y control de términos legales (Ley 675)"
            acciones={!loading && properties.length > 0 ? botonNueva : undefined}
          />

          {loading && <Esqueleto variante="completo" filas={3} etiquetaAccesible="Cargando asambleas…" />}

          {falloPropiedades && <FalloDeCarga fallo={falloPropiedades} titulo="No pudimos cargar tus copropiedades." alReintentar={reintentar} />}

          {!loading && !falloPropiedades && properties.length === 0 && (
            <Vacio
              icono={Gavel}
              titulo="Crea una propiedad primero para convocar asambleas."
              texto="Cada convocatoria se hace para una copropiedad."
              acciones={<Boton href="/dashboard/propiedades" flecha="crea">Agregar propiedad</Boton>}
            />
          )}

          {!loading && properties.length > 0 && (
            <>
              <PestanasUnidas
                className="as-pest"
                etiquetaAccesible="Copropiedad"
                valor={propertyId}
                alCambiar={elegirPropiedad}
                items={properties.map((p) => ({ id: p.id, etiqueta: p.name }))}
              />

              <p className="k-apoyo" style={{ margin: "0 0 20px" }}>{QUE_HACE}</p>

              {/* Formulario */}
              {showForm && (
                <form onSubmit={createAssembly} className="as-form">
                  <Panel titulo="Nueva convocatoria" titular icono={Gavel} tono="fuchsia" nivel={2}>
                    <OpcionesFila etiquetaAccesible="Tipo de asamblea">
                      {(["ordinaria", "extraordinaria"] as const).map((t) => (
                        <OpcionFila
                          key={t}
                          name="as-tipo"
                          value={t}
                          icono={TIPO_META[t].icono}
                          tono={TIPO_META[t].tono}
                          etiqueta={TIPO_META[t].label}
                          detalle={TIPO_META[t].detalle}
                          checked={type === t}
                          onChange={() => setType(t)}
                        />
                      ))}
                    </OpcionesFila>

                    <div className="as-campos">
                      <Campo id="as-fecha" etiqueta="Fecha y hora">
                        <Entrada id="as-fecha" type="datetime-local" value={dateStr} onChange={(e) => setDateStr(e.target.value)} />
                      </Campo>
                      <Campo id="as-modalidad" etiqueta="Modalidad">
                        <Selector id="as-modalidad" value={modality} onChange={(e) => setModality(e.target.value)}>
                          <option value="presencial">Presencial</option>
                          <option value="virtual">Virtual</option>
                          <option value="mixta">Mixta</option>
                        </Selector>
                        {modality !== "presencial" && (
                          <p className="k-apoyo" style={{ marginTop: 8 }}>
                            Verifica que tu reglamento lo permita y guarda prueba de quién participó y qué decidió (Art. 42, Ley 675): SOPH.IA no
                            registra la asistencia ni los votos.
                          </p>
                        )}
                      </Campo>
                      <Campo id="as-lugar" etiqueta={modality === "virtual" ? "Enlace de la reunión" : "Lugar"} className="ancho">
                        <Entrada
                          id="as-lugar"
                          value={location}
                          onChange={(e) => setLocation(e.target.value)}
                          placeholder={modality === "virtual" ? "https://meet…" : "Ej: Salón social"}
                          maxLength={300}
                        />
                      </Campo>
                      <Campo id="as-agenda" etiqueta="Orden del día (un punto por línea)" className="ancho">
                        <AreaTexto id="as-agenda" value={agendaText} onChange={(e) => setAgendaText(e.target.value)} rows={8} />
                      </Campo>
                    </div>

                    {/* Comprobación del plazo legal */}
                    {antelacion && (
                      <div style={{ marginBottom: 18 }}>
                        <Aviso
                          enLinea
                          rol={null}
                          tipo={antelacion.nivel === "cumple" || antelacion.nivel === "sin_minimo" ? "ok" : "aviso"}
                          titulo={antelacion.titulo}
                          texto={antelacion.texto}
                        />
                      </div>
                    )}

                    {formError && !formAccion && <p className="k-err" role="alert" style={{ margin: "0 0 14px" }}>{formError}</p>}
                    {formError && formAccion && (
                      <div style={{ marginBottom: 14 }}>
                        <Aviso enLinea tipo="error" titulo={formError} accion={formAccion} />
                      </div>
                    )}

                    <Boton type="submit" icono={Gavel} tono="fuchsia" cargando={creating} textoCargando="Creando…">
                      Crear y abrir convocatoria
                    </Boton>
                  </Panel>
                </form>
              )}

              {/* Avisos */}
              {notice && (
                <div style={{ marginBottom: 20 }}>
                  <Aviso enLinea tipo="aviso" titulo={notice} />
                </div>
              )}
              {createdId && (
                <div className="as-ok">
                  <Loseta icono={CircleCheck} tono="green" tam={36} />
                  <span>Convocatoria creada.</span>
                  <Boton href={`/asambleas/${createdId}/convocatoria`} nuevaPestana icono={Printer} tono="green" tam={40}>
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
              {asambleas.cargando && <Esqueleto variante="tabla" filas={3} etiquetaAccesible="Cargando asambleas…" />}
              {asambleas.fallo && <FalloDeCarga enLinea={Boolean(asambleas.datos)} fallo={asambleas.fallo} titulo="No pudimos cargar las asambleas." alReintentar={asambleas.reintentar} />}
              {!asambleas.datos ? null : assemblies.length === 0 ? (
                <Vacio
                  icono={Landmark}
                  titulo="Sin asambleas convocadas en esta propiedad"
                  texto="La convocatoria revisa la antelación que pide la Ley 675, y los términos del acta se vigilan aquí y en la Bitácora."
                  acciones={!showForm ? <Boton flecha="crea" onClick={() => setShowForm(true)}>Nueva convocatoria</Boton> : undefined}
                />
              ) : (
                <ul className="as-lista" aria-label="Asambleas">
                  {assemblies.map((a) => {
                    const terminos = terminosDeLaAsamblea(new Date(a.date));
                    const past = terminos.reunion <= fechaEnBogota(new Date());
                    // Con cuánta antelación se envió de verdad (no con cuánta se creó): es lo que importa si alguien impugna.
                    const envio = a.convokedAt ? evaluarAntelacion(a.type, terminos.reunion, fechaEnBogota(new Date(a.convokedAt))) : null;
                    const cancelled = a.status === "cancelada";
                    const meta = TIPO_META[a.type] ?? TIPO_META.ordinaria;

                    return (
                      <li key={a.id} className={unir("as-item", cancelled && "cancelada")}>
                        <Loseta icono={cancelled ? Ban : meta.icono} tono={cancelled ? "red" : meta.tono} suave={cancelled} />
                        <div className="as-cab">
                          <Categoria tono={meta.tono}>{meta.label}</Categoria>
                          <h3>{fmtDate(a.date)}</h3>
                          {cancelled ? (
                            <Etiqueta icono={Ban} tono="red">Cancelada</Etiqueta>
                          ) : a.convokedAt ? (
                            <Etiqueta icono={MailCheck} tono="green">Convocada</Etiqueta>
                          ) : (
                            <Etiqueta icono={Clock} tono="amber">Sin enviar</Etiqueta>
                          )}
                        </div>

                        {!cancelled && (
                          <p className="as-datos">
                            {past ? (
                              <>
                                Acta: a más tardar el {fmtShort(terminos.acta)}
                                {a.actaReadyAt ? " ✓ publicada" : ""} · Impugnación hasta {fmtShort(terminos.impugnacion)} (fechas de referencia)
                              </>
                            ) : (
                              <>
                                {a.modality.charAt(0).toUpperCase() + a.modality.slice(1)}
                                {a.location ? ` · ${a.location}` : ""} · {a.agenda?.length || 0} puntos
                              </>
                            )}
                          </p>
                        )}

                        {!cancelled && envio && a.convokedAt && envio.dias >= 0 && (
                          <p className="as-datos">
                            Convocatoria marcada como enviada el {fmtShort(fechaEnBogota(new Date(a.convokedAt)))}, con {envio.dias}{" "}
                            {envio.dias === 1 ? "día" : "días"} de antelación
                            {envio.nivel === "insuficiente" ? " — menos de los 15 que pide la ley para la ordinaria: podría ser impugnable." : "."}
                          </p>
                        )}

                        {sentOkId === a.id && (
                          <p className="as-enviada" role="status">
                            <Check aria-hidden="true" focusable="false" />
                            {sentOkText}
                          </p>
                        )}

                        <div className="as-acc">
                          <BotonFila href={`/asambleas/${a.id}/convocatoria`} nuevaPestana icono={Printer} tono="slate">
                            Convocatoria
                          </BotonFila>
                          {!cancelled && !past && (
                            <BotonFila onClick={() => setPorEnviar(a)} disabled={busyId === a.id} icono={Send} tono="teal">
                              {busyId === a.id ? "Enviando…" : "Enviar por correo"}
                            </BotonFila>
                          )}
                          {!cancelled && !past && !a.convokedAt && (
                            <BotonFila onClick={() => patch(a.id, "mark_convoked")} disabled={busyId === a.id} icono={Check} tono="green">
                              Marcar enviada
                            </BotonFila>
                          )}
                          {!cancelled && past && !a.actaReadyAt && (
                            <BotonFila onClick={() => patch(a.id, "acta_ready")} disabled={busyId === a.id} icono={FileCheck2} tono="green">
                              Acta publicada
                            </BotonFila>
                          )}
                          <span className="sep" />
                          {!cancelled ? (
                            <BotonFila onClick={() => setPorCancelar(a)} disabled={busyId === a.id} icono={Ban} tono="red">
                              Cancelar asamblea
                            </BotonFila>
                          ) : (
                            <BotonFila onClick={() => patch(a.id, "restore")} disabled={busyId === a.id} icono={RotateCcw} tono="green">
                              Restaurar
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
        abierto={!!porEnviar}
        alCerrar={() => setPorEnviar(null)}
        titulo={`¿Enviar la convocatoria a las unidades con correo de ${porEnviar ? nombreDe(porEnviar.propertyId) : "la copropiedad"}?`}
        acciones={
          <>
            <Boton variante="secundario" onClick={() => setPorEnviar(null)}>Cancelar</Boton>
            <Boton
              icono={Send}
              tono="teal"
              onClick={() => {
                const a = porEnviar;
                setPorEnviar(null);
                if (a) void sendByEmail(a);
              }}
            >
              Enviar convocatoria
            </Boton>
          </>
        }
      >
        {porEnviar?.convokedAt && <p>Ya figura como enviada: tus propietarios la recibirían otra vez.</p>}
        <p>
          Consumirá parte de tu cuota mensual de correos. Sale a los correos del directorio: si en una unidad está el del arrendatario,
          el propietario no la recibe. La ley pide además adjuntar la relación de quienes adeudan expensas comunes (Art. 39, parágrafo 2):
          SOPH.IA no la agrega.
        </p>
      </Modal>

      <Modal
        abierto={!!porCancelar}
        alCerrar={() => setPorCancelar(null)}
        titulo="¿Cancelar esta asamblea?"
        acciones={
          <>
            <Boton variante="secundario" onClick={() => setPorCancelar(null)}>Volver</Boton>
            <Boton
              variante="peligro"
              lleno
              icono={Ban}
              onClick={() => {
                const a = porCancelar;
                setPorCancelar(null);
                if (a) void patch(a.id, "cancel");
              }}
            >
              Sí, cancelar la asamblea
            </Boton>
          </>
        }
      >
        <p>
          Sus términos desaparecerán de la Bitácora y podrás restaurarla después. Cancelarla aquí no les avisa a los propietarios: si ya
          recibieron la convocatoria, infórmales con un comunicado.
        </p>
      </Modal>
    </div>
  );
}

/**
 * Envoltorio del gate. La comprobación va en un componente SIN hooks para que
 * AsambleasPage no llegue a montarse cuando la función está pausada: con el
 * early-return dentro, sus useEffect ya habían disparado las peticiones de
 * carga y se descargaban datos que nadie iba a ver.
 */
export default function AsambleasRoute() {
  const { visible } = useModulos();
  if (!visible("asambleas")) {
    return (
      <div>
        <Header title="Asambleas" subtitle="Convocatorias y control de términos legales (Ley 675)" />
        <ComingSoon
          icon={Gavel}
          title="Asambleas"
          description="La convocatoria de asambleas y el control de términos de la Ley 675 vuelven pronto — los estamos afinando antes de activarlos."
        />
      </div>
    );
  }
  return <AsambleasPage />;
}
