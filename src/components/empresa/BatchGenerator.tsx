"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DOC_KIND_LABELS, docTypesFromSelection, type DocKind } from "@/lib/generation/doc-kind";
import { avisoDeLote, type AvisoDeLote } from "@/lib/generation/aviso-lote";
import { avisoDeReintento, type AvisoDeReintento } from "@/lib/generation/reintento-lote";
import { FalloDeCarga } from "@/components/dashboard/FalloDeCarga";
import { pedirDatos, type Fallo } from "@/components/dashboard/carga";
import { useDatos } from "@/components/dashboard/useDatos";
import { VER_PLANES } from "@/lib/limite-de-plan";
import {
  AccionesFila,
  Aviso,
  Boton,
  BotonFila,
  Buscador,
  Casilla,
  Esqueleto,
  Estado,
  Opcion,
  Panel,
  ProgresoGeneracion,
  RejillaMeses,
  Segmentos,
  SinResultados,
  Tabla,
  Vacio,
  type EtapaGeneracion,
} from "@/components/kit";

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

type PreviewRow = {
  propertyId: string;
  name: string;
  city: string | null;
  groupLabel: string | null;
  fileCount: number;
  ready: boolean;
  alreadyGenerated: boolean;
};

type Progress = {
  month: number; year: number;
  total: number; completed: number; failed: number; pending: number; processing: number; done: boolean;
  items: { generationId: string; propertyName: string; status: string; errorMessage: string | null }[];
};

/** El lote abierto va en la dirección: al recargar o volver con «Atrás» se sigue viendo su avance y se pueden reintentar las fallidas. */
const PARAMETRO_LOTE = "lote";
function ponerEnLaDireccion(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set(PARAMETRO_LOTE, id);
  else url.searchParams.delete(PARAMETRO_LOTE);
  window.history.replaceState(null, "", url);
}

export type LoteEnCurso = { id: string; month: number; year: number };

export function BatchGenerator({ loteInicial = null, enCurso = null, sinVigencia }: {
  /** El de la dirección (`?lote=`). */
  loteInicial?: string | null;
  /** El último lote que todavía se está procesando, para volver a él aunque se haya entrado por el menú. */
  enCurso?: LoteEnCurso | null;
  /** El plan venció: se puede consultar, no lanzar. Trae el motivo. */
  sinVigencia?: string;
}) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const years = [now.getFullYear(), now.getFullYear() - 1];

  // Un lote produce UN tipo de documento. Informe y acta necesitan insumos
  // distintos, así que mezclarlos en el mismo lote ensuciaba ambos resultados.
  const [docKind, setDocKind] = useState<DocKind>("informe");
  const [includePptx, setIncludePptx] = useState(false);
  const [regenerate, setRegenerate] = useState(false);
  const [query, setQuery] = useState("");
  const [launching, setLaunching] = useState(false);
  const [aviso, setAviso] = useState<AvisoDeLote | null>(null);

  const [batchId, setBatchId] = useState<string | null>(loteInicial);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [falloDelLote, setFalloDelLote] = useState<Fallo | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [avisoReintento, setAvisoReintento] = useState<AvisoDeReintento | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [pendiente, setPendiente] = useState<LoteEnCurso | null>(enCurso);

  // Qué copropiedades están listas para el periodo y el documento elegidos.
  const consulta = `/api/empresa/batch?month=${month}&year=${year}&docKind=${docKind}`;
  const vista = useDatos<{ properties?: PreviewRow[] }>(batchId ? null : consulta);
  const rows = useMemo(() => (Array.isArray(vista.datos?.properties) ? vista.datos.properties : []), [vista.datos]);
  // Por defecto van las que tienen datos y aún no tienen ese documento; lo que se marca a mano vale solo para ese periodo.
  const [aMano, setAMano] = useState<{ consulta: string; ids: Set<string> } | null>(null);
  const porDefecto = useMemo(() => new Set(rows.filter((p) => p.ready && !p.alreadyGenerated).map((p) => p.propertyId)), [rows]);
  const selected = aMano?.consulta === consulta ? aMano.ids : porDefecto;
  const setSelected = (ids: Set<string>) => setAMano({ consulta, ids });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q) || (r.city || "").toLowerCase().includes(q));
  }, [rows, query]);

  const readyCount = rows.filter((r) => r.ready).length;
  const selectableIds = rows.filter((r) => r.ready).map((r) => r.propertyId);

  const toggle = (id: string) => {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };
  const selectAllReady = () => setSelected(new Set(selectableIds));
  const clearAll = () => setSelected(new Set());

  const abrirLote = (id: string) => {
    setProgress(null);
    setFalloDelLote(null);
    setAvisoReintento(null);
    setBatchId(id);
    ponerEnLaDireccion(id);
  };
  const nuevoLote = () => {
    // Se deja en marcha y se podrá volver a él; uno que ya terminó no se ofrece más.
    if (batchId && progress) setPendiente(progress.done ? null : { id: batchId, month: progress.month, year: progress.year });
    setBatchId(null);
    setProgress(null);
    setFalloDelLote(null);
    setAvisoReintento(null);
    setAviso(null);
    setAMano(null);
    ponerEnLaDireccion(null);
  };

  const launch = async () => {
    setAviso(null);
    if (selected.size === 0) return;
    setLaunching(true);
    const r = await pedirDatos<{ batchId: string }>("/api/empresa/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, year, docTypes: docTypesFromSelection({ kind: docKind, includePptx }), propertyIds: [...selected], regenerate }),
    });
    setLaunching(false);
    if (!r.ok) {
      // El texto del servidor, con los motivos; sin respuesta suya (se cayó la red), lo que se sabe.
      const estado = r.fallo.salida === "planes" ? 403 : 500;
      setAviso(avisoDeLote(false, estado, { ...r.datos, error: r.fallo.texto }));
      return;
    }
    // Salió, pero puede que no con todas: se dice cuáles quedaron por fuera y por qué.
    setAviso(avisoDeLote(true, 200, r.datos));
    abrirLote(r.datos.batchId);
  };

  // Poll progress once a batch is running.
  const poll = useCallback(async (id: string) => {
    const r = await pedirDatos<Progress>(`/api/empresa/batch/${id}`);
    if (r.ok) {
      setProgress(r.datos);
      setFalloDelLote(null);
    } else setFalloDelLote(r.fallo);
  }, []);

  useEffect(() => {
    if (!batchId) return;
    // La primera consulta también sale del temporizador: así el efecto no cambia estado al montarse.
    const primera = setTimeout(() => void poll(batchId), 0);
    pollRef.current = setInterval(() => void poll(batchId), 4000);
    return () => {
      clearTimeout(primera);
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [batchId, poll]);

  useEffect(() => {
    if (progress?.done && pollRef.current) clearInterval(pollRef.current);
  }, [progress?.done]);

  const retryFailed = async () => {
    if (!batchId) return;
    setRetrying(true);
    setAvisoReintento(null);
    try {
      const res = await fetch(`/api/empresa/batch/${batchId}`, { method: "POST" });
      const data = await res.json().catch(() => null);
      // 429 (tope mensual), 400 (fallidas de un mes anterior) y los reintentos parciales se explican; antes se ignoraba la respuesta.
      setAvisoReintento(avisoDeReintento(res.ok, res.status, data));
      await poll(batchId);
      // Solo hay que volver a mirar el avance si algo se reencoló.
      const reencoladas = res.ok && data && typeof data.requeued === "number" ? data.requeued : 0;
      if (reencoladas > 0 && (!pollRef.current || progress?.done)) {
        pollRef.current = setInterval(() => poll(batchId), 4000);
      }
    } catch {
      setAvisoReintento({ tipo: "error", titulo: "Error de conexión al reintentar las fallidas." });
    } finally {
      setRetrying(false);
    }
  };

  // ── Progress view ──────────────────────────────────────────────────────────
  if (batchId && !progress) {
    return (
      <div className="emp-lote">
        {falloDelLote ? (
          <FalloDeCarga fallo={falloDelLote} titulo="No pudimos abrir ese lote." alReintentar={() => { setFalloDelLote(null); void poll(batchId); }} />
        ) : (
          <Esqueleto variante="bloque" etiquetaAccesible="Cargando el avance del lote…" />
        )}
        <div style={{ marginTop: 20 }}>
          <Boton variante="secundario" flecha="vuelve" onClick={nuevoLote}>Preparar otro lote</Boton>
        </div>
      </div>
    );
  }
  if (batchId && progress) {
    const pct = progress.total ? Math.round(((progress.completed + progress.failed) / progress.total) * 100) : 0;
    const enCola = progress.pending + progress.processing;
    // Una fila por propiedad del lote, con el estado real de su generación.
    const etapas: EtapaGeneracion[] = progress.items.map((it) => ({
      nombre: it.propertyName,
      estado:
        it.status === "completed" ? "listo"
        : it.status === "failed" ? "error"
        : it.status === "processing" ? "curso"
        : "espera",
      motivo: it.status === "failed" ? it.errorMessage || undefined : undefined,
    }));
    return (
      <div className="emp-lote">
        <style href="k-empresa-lote" precedence="default">{CSS_LOTE}</style>
        <div className="emp-prog">
          {aviso && <Aviso enLinea tipo={aviso.tipo} titulo={aviso.titulo} texto={aviso.texto} alCerrar={() => setAviso(null)} className="emp-lote-err" />}
          {avisoReintento && (
            <Aviso
              enLinea
              tipo={avisoReintento.tipo}
              titulo={avisoReintento.titulo}
              texto={avisoReintento.texto}
              alCerrar={() => setAvisoReintento(null)}
              className="emp-lote-err"
            />
          )}
          <ProgresoGeneracion
            titulo={`Lote de ${MONTHS[progress.month - 1].toLowerCase()} ${progress.year}`}
            subtitulo={
              `${progress.completed} de ${progress.total} listas` +
              ` · ${enCola} en cola` +
              (progress.failed > 0 ? ` · ${progress.failed} ${progress.failed === 1 ? "fallida" : "fallidas"}` : "")
            }
            porcentaje={pct}
            etapas={etapas}
            nota={progress.done ? "Completado." : "Generando… el procesamiento continúa aunque cierres esta página."}
            acciones={
              <>
                {progress.failed > 0 && (
                  <Boton variante="secundario" onClick={retryFailed} cargando={retrying} textoCargando="Reintentando…">
                    Reintentar fallidas
                  </Boton>
                )}
                <Boton variante="secundario" onClick={nuevoLote}>
                  Nuevo lote
                </Boton>
                <Boton href="/empresa/propiedades" flecha="avanza">Ver propiedades</Boton>
              </>
            }
          />
        </div>
      </div>
    );
  }

  // ── Configuration view ─────────────────────────────────────────────────────
  const hayConsulta = query.trim().length > 0;
  return (
    <div className="emp-lote">
      <style href="k-empresa-lote" precedence="default">{CSS_LOTE}</style>
      {sinVigencia && <Aviso enLinea rol={null} tipo="aviso" titulo={sinVigencia} texto="Mientras tanto puedes consultar tu portafolio y los documentos que ya generaste." accion={{ ...VER_PLANES }} className="emp-lote-err" />}
      {pendiente && (
        <Aviso enLinea tipo="info" titulo={`Tu lote de ${MONTHS[pendiente.month - 1].toLowerCase()} ${pendiente.year} sigue en proceso.`}
          accion={{ etiqueta: "Ver avance", alElegir: () => abrirLote(pendiente.id) }} className="emp-lote-err" />
      )}
      {aviso && <Aviso enLinea tipo={aviso.tipo} titulo={aviso.titulo} texto={aviso.texto} accion={aviso.verPlanes ? { ...VER_PLANES } : undefined} className="emp-lote-err" />}

      {/* Periodo + documento */}
      <div className="emp-conf">
        <Panel titulo="Periodo" nota={`${MONTHS[month - 1]} ${year}`} className="emp-conf-per">
          <Segmentos
            etiquetaAccesible="Año del lote"
            valor={String(year)}
            alCambiar={(id) => setYear(Number(id))}
            items={years.map((y) => ({ id: String(y), etiqueta: String(y) }))}
            className="emp-anios"
          />
          <RejillaMeses
            nombre="batchMonth"
            etiquetaAccesible={`Mes del lote · ${year}`}
            valor={month}
            alCambiar={setMonth}
          />
        </Panel>

        <Panel titulo="Documento" nota="uno por lote" className="emp-conf-doc">
          <div className="k-ctls" role="radiogroup" aria-label="Documento a generar">
            {(["informe", "acta"] as const).map((k) => (
              <Opcion
                key={k}
                name="batchDocKind"
                etiqueta={DOC_KIND_LABELS[k]}
                checked={docKind === k}
                onChange={() => { setDocKind(k); if (k === "acta") setIncludePptx(false); }}
              />
            ))}
          </div>
          <div className="k-ctls emp-pptx">
            <Casilla
              etiqueta="Incluir presentación"
              detalle={docKind === "informe" ? "Diapositivas del informe de gestión." : "Un acta no tiene diapositivas."}
              checked={includePptx}
              disabled={docKind !== "informe"}
              onChange={(e) => setIncludePptx(e.target.checked)}
            />
          </div>
        </Panel>
      </div>

      {/* Lista de propiedades */}
      <Panel
        titulo="Propiedades"
        nota={`${readyCount} de ${rows.length} con datos del mes · ${selected.size} ${selected.size === 1 ? "seleccionada" : "seleccionadas"}`}
        className="emp-lista"
      >
        <div className="emp-barra">
          <Buscador
            etiquetaAccesible="Buscar propiedad"
            placeholder="Buscar propiedad…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="emp-barra-acc">
            <Casilla etiqueta="Regenerar ya generadas" checked={regenerate} onChange={(e) => setRegenerate(e.target.checked)} />
            <Boton variante="fantasma" tam={40} onClick={selectAllReady} disabled={selectableIds.length === 0}>
              Todas las listas
            </Boton>
            <Boton variante="fantasma" tam={40} onClick={clearAll} disabled={selected.size === 0}>
              Ninguna
            </Boton>
          </div>
        </div>

        {vista.fallo && <FalloDeCarga nivel={3} enLinea={Boolean(vista.datos)} fallo={vista.fallo} titulo="No pudimos cargar tus copropiedades." alReintentar={vista.reintentar} />}
        {vista.cargando ? (
          <Esqueleto variante="tabla" filas={4} etiquetaAccesible="Cargando las propiedades…" />
        ) : vista.datos && (
          <Tabla<PreviewRow>
            etiquetaAccesible={`Propiedades para el lote de ${MONTHS[month - 1].toLowerCase()} ${year}`}
            filas={filtered}
            claveFila={(p) => p.propertyId}
            vacio={
              hayConsulta ? (
                <SinResultados
                  nivel={3}
                  consulta={query.trim()}
                  titulo={`No encontramos «${query.trim()}» en tu portafolio.`}
                  texto="Busca por nombre o ciudad de la copropiedad."
                  acciones={<Boton variante="fantasma" onClick={() => setQuery("")}>Limpiar búsqueda</Boton>}
                />
              ) : (
                <Vacio
                  nivel={3}
                  titulo="No hay propiedades para este periodo."
                  acciones={<Boton variante="secundario" href="/empresa/propiedades">Ver propiedades</Boton>}
                />
              )
            }
            columnas={[
              {
                id: "sel",
                titulo: "Incluir",
                ancho: "56px",
                principal: true,
                celda: (p) => (
                  <Casilla
                    checked={selected.has(p.propertyId)}
                    disabled={!p.ready}
                    onChange={() => toggle(p.propertyId)}
                    aria-label={p.ready ? `Incluir ${p.name}` : `${p.name}: faltan datos del mes`}
                  />
                ),
              },
              {
                id: "prop",
                titulo: "Propiedad",
                ancho: "minmax(0, 3fr)",
                celda: (p) => (
                  <span className="emp-lnom">
                    <b>{p.name}</b>
                    <span>{p.city || "Sin ciudad"}{p.groupLabel ? ` · ${p.groupLabel}` : ""}</span>
                  </span>
                ),
              },
              {
                id: "datos",
                titulo: "Datos del mes",
                ancho: "minmax(0, 1.6fr)",
                celda: (p) =>
                  p.ready ? (
                    <Estado tipo="ok" tamLetra={14}>
                      {p.fileCount} {p.fileCount === 1 ? "archivo" : "archivos"}
                    </Estado>
                  ) : (
                    <Estado tipo="falta" tamLetra={14}>Faltan datos</Estado>
                  ),
              },
              {
                id: "gen",
                titulo: "Este periodo",
                ancho: "minmax(0, 1.4fr)",
                celda: (p) =>
                  p.alreadyGenerated ? (
                    <Estado tipo="ok" tamLetra={14}>Ya generado</Estado>
                  ) : (
                    <Estado tipo="pendiente" tamLetra={14}>Sin generar</Estado>
                  ),
              },
              {
                id: "acc",
                titulo: "Acciones",
                tituloOculto: true,
                alinear: "fin",
                ancho: "auto",
                claseCelda: "k-td-acc",
                celda: (p) =>
                  p.ready ? null : (
                    <AccionesFila>
                      <BotonFila href={`/empresa/propiedades/${p.propertyId}`} aria-label={`Cargar datos de ${p.name}`}>
                        Cargar datos
                      </BotonFila>
                    </AccionesFila>
                  ),
              },
            ]}
          />
        )}
      </Panel>

      <div className="emp-lanzar">
        <Boton
          tam={56}
          flecha="avanza"
          onClick={launch}
          disabled={selected.size === 0 || Boolean(sinVigencia)}
          cargando={launching}
          textoCargando="Iniciando el lote…"
          ancho="movil"
        >
          Generar {selected.size} {selected.size === 1 ? "propiedad" : "propiedades"}
        </Boton>
        <p>
          Solo se generan las propiedades con datos cargados. Las demás aparecen como «Faltan datos».
        </p>
      </div>
    </div>
  );
}

const CSS_LOTE = `
.emp-lote-err { margin-bottom: 24px; }
.emp-conf { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); column-gap: var(--g); align-items: start; margin-bottom: 48px; }
.emp-conf-per { grid-column: 1 / 8; }
.emp-conf-doc { grid-column: 8 / 13; }
.emp-anios { margin-bottom: 16px; }
.emp-pptx { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); }
.emp-lista { margin-bottom: 32px; }
.emp-barra { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 16px; }
.emp-barra > .k-campo { flex: 1 1 280px; max-width: 420px; }
.emp-barra-acc { display: flex; align-items: center; gap: 4px 12px; flex-wrap: wrap; margin-left: auto; }
.emp-lnom { display: block; min-width: 0; }
.emp-lnom b { display: block; font-size: 16px; font-weight: 650; line-height: 1.2; overflow-wrap: anywhere; }
.emp-lnom > span { display: block; margin-top: 3px; font-size: 14px; line-height: 1.3; color: var(--ink-3); }
.emp-lanzar { display: flex; align-items: center; gap: 12px 20px; flex-wrap: wrap; }
.emp-lanzar p { margin: 0; flex: 1 1 280px; font-size: 14px; line-height: 1.4; color: var(--ink-2); max-width: 56ch; }
.emp-prog { max-width: 760px; }
@media (max-width: 1180px) {
  .emp-conf-per, .emp-conf-doc { grid-column: 1 / -1; }
  .emp-conf-doc { margin-top: 32px; }
}
@media (max-width: 860px) {
  .emp-conf { display: block; margin-bottom: 36px; }
  .emp-barra > .k-campo { flex: 1 1 100%; max-width: none; }
  .emp-barra-acc { margin-left: 0; }
  .emp-barra-acc > .k-ctl { flex: 1 1 100%; }
}
`;
