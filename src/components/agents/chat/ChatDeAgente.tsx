"use client";

import "./chat.css";
import { ArrowDown, ArrowLeft, Building2, ChevronDown, Ellipsis, FileText, PanelLeft, SquarePen, Pencil, Trash2, NotebookPen } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type DragEvent } from "react";
import { GuiasDeAgente } from "@/components/agents/GuiasDeAgente";
import { TarjetasDeAcciones } from "@/components/agents/TarjetasDeAcciones";
import { EVENTO_PEDIDO, tomarPedido } from "@/components/dashboard/pedido";
import { AGENTES, AreaTexto, avisar, Boton, Entrada, MenuMas, Modal, Sigilo, type AgenteId, type ItemMenu } from "@/components/kit";
import { useLente } from "@/components/kit/Vidrio";
import { SUGERENCIAS } from "@/lib/agent-sugerencias";
import { AGENTS, AGENT_IDS, type AgentId } from "@/lib/agents";
import { deleteAudio, getPendingAudios, saveAudio } from "@/lib/audio-storage";
import { revisarArchivos } from "./archivos";
import { Compositor, type ManejoDelCompositor } from "./Compositor";
import { Conversaciones } from "./Conversaciones";
import { Pregunta, Respuesta } from "./Mensajes";
import { useChatDeAgente, type Mensaje, type Pendiente } from "./useChatDeAgente";

function useMedia(consulta: string): boolean {
  return useSyncExternalStore(
    (avisa) => { const m = window.matchMedia(consulta); m.addEventListener("change", avisa); return () => m.removeEventListener("change", avisa); },
    () => window.matchMedia(consulta).matches,
    () => false,
  );
}

const CLAVE_LISTA = "sophia-chat-lista";
const leerGuardado = (clave: string): string | null => { try { return localStorage.getItem(clave); } catch { return null; } };

/** Seguir la conversación con un toque. Solo cuando la respuesta da para eso. */
const seguir = (m: Mensaje): { titulo: string; pedido: string }[] => {
  if (m.content.length < 350 || m.fallo) return [];
  const conArchivo = (m.attachments ?? []).some((a) => a.generado);
  return [
    ...(conArchivo ? [] : [{ titulo: "Pásalo a Word", pedido: "Pásame esa respuesta a un documento de Word, con formato y listo para enviar." }]),
    { titulo: "Más corto", pedido: "Dímelo más corto: solo lo que tengo que saber." },
    { titulo: "¿Qué hago primero?", pedido: "¿Qué hago primero y para cuándo?" },
  ];
};

export function ChatDeAgente({ agente }: { agente: AgentId }) {
  const router = useRouter();
  const inicial = useSearchParams().get("pregunta") ?? "";
  const chat = useChatDeAgente(agente);
  const { mensajes, turno, clave, enviar } = chat;
  const datos = AGENTES[agente as AgenteId];

  const [texto, setTexto] = useState(inicial);
  const [pendientes, setPendientes] = useState<Pendiente[]>([]);
  const [avisos, setAvisos] = useState<string[]>([]);
  const [editando, setEditando] = useState<Mensaje | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [abajo, setAbajo] = useState(true);
  const [dialogo, setDialogo] = useState<"nombre" | "eliminar" | "memoria" | null>(null);

  const ancha = useMedia("(min-width: 1180px)");
  const [listaFija, setListaFija] = useState(() => typeof window === "undefined" || leerGuardado(CLAVE_LISTA) !== "no");
  const cajon = useRef<HTMLDialogElement>(null);
  const rollo = useRef<HTMLDivElement>(null);
  const compositor = useRef<ManejoDelCompositor>(null);
  const barraIzq = useRef<HTMLSpanElement>(null);
  const barraDer = useRef<HTMLSpanElement>(null);
  useLente(barraIzq, { bisel: 12, fuerza: 26, desenfoque: 4 });
  useLente(barraDer, { bisel: 12, fuerza: 26, desenfoque: 4 });

  const alternarLista = () => {
    if (!ancha) { cajon.current?.showModal(); return; }
    setListaFija((v) => { try { localStorage.setItem(CLAVE_LISTA, v ? "no" : "si"); } catch { /* sin almacenamiento */ } return !v; });
  };

  /* ── desplazamiento: la pregunta queda arriba y la respuesta se lee desde el principio, sin que la pantalla la persiga ── */
  const irAbajo = useCallback((suave = true) => { const r = rollo.current; r?.scrollTo({ top: r.scrollHeight, behavior: suave ? "smooth" : "instant" }); }, []);
  const mirarFondo = useCallback(() => { const r = rollo.current; if (r) setAbajo(r.scrollHeight - r.scrollTop - r.clientHeight < 120); }, []);
  useLayoutEffect(() => {
    const r = rollo.current;
    if (!r) return;
    const medir = () => { r.style.setProperty("--ch-alto", `${r.clientHeight}px`); mirarFondo(); };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(r);
    return () => ro.disconnect();
  }, [mirarFondo]);
  const preguntas = mensajes?.filter((m) => m.role === "user").length ?? 0;
  const vistas = useRef({ clave: "", preguntas: 0 });
  useLayoutEffect(() => {
    const antes = vistas.current;
    if (mensajes && (antes.clave !== clave || preguntas !== antes.preguntas)) irAbajo(antes.clave === clave && antes.preguntas > 0);
    if (mensajes) vistas.current = { clave, preguntas };
  }, [mensajes, clave, preguntas, irAbajo]);
  useEffect(() => { mirarFondo(); }, [mensajes, mirarFondo]);

  /* ── archivos ── */
  const agregar = useCallback((archivos: File[]) => {
    if (archivos.length === 0) return;
    setPendientes((ya) => {
      const { validos, avisos: nuevos } = revisarArchivos(archivos, ya.length);
      setAvisos(nuevos);
      return [...ya, ...validos.map((file) => ({ id: crypto.randomUUID(), file, vista: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined }))];
    });
    compositor.current?.enfocar();
  }, []);
  const quitar = useCallback((id: string) => setPendientes((ya) => ya.filter((p) => {
    if (p.id !== id) return true;
    if (p.vista) URL.revokeObjectURL(p.vista);
    if (p.persistedId) deleteAudio(p.persistedId).catch(() => {});
    return false;
  })), []);
  // Una nota de voz recién grabada se guarda en el equipo hasta que se envía: cerrar la pestaña sin querer no la pierde.
  const grabada = async (file: File) => {
    const persistedId = await saveAudio(agente, file).catch(() => undefined);
    setPendientes((ya) => [...ya, { id: crypto.randomUUID(), file, persistedId }]);
  };
  useEffect(() => {
    getPendingAudios(agente)
      .then((l) => { if (l.length > 0) setPendientes((ya) => (ya.length > 0 ? ya : l.slice(0, 5).map((a) => ({ id: a.id, file: new File([a.blob], a.fileName, { type: a.mimeType }), persistedId: a.id })))); })
      .catch(() => {});
  }, [agente]);
  const conArchivos = (e: DragEvent) => e.dataTransfer.types.includes("Files");

  /* ── enviar ── */
  const mandar = useCallback(async (t: string, extra: { pendientes?: Pendiente[]; reemplazar?: Mensaje; enNueva?: boolean } = {}) => {
    const fue = await enviar({ texto: t.trim(), pendientes: extra.pendientes, archivos: extra.reemplazar?.attachments ?? undefined, reemplazar: extra.reemplazar, enNueva: extra.enNueva });
    for (const p of fue ? (extra.pendientes ?? []) : []) if (p.vista) URL.revokeObjectURL(p.vista);
    return fue;
  }, [enviar]);
  const enviarCuadro = async () => {
    const [t, p, e] = [texto, pendientes, editando];
    if (e && e.content === t.trim() && p.length === 0) { setEditando(null); setTexto(""); return; }
    setTexto(""); setAvisos([]); setEditando(null);
    if (p.length === 0) { void mandar(t, { reemplazar: e ?? undefined }); return; }
    // Con archivos se espera a que suban: si fallan, todo vuelve al cuadro.
    if (await mandar(t, { pendientes: p, reemplazar: e ?? undefined })) setPendientes((ya) => ya.filter((x) => !p.includes(x)));
    else setTexto((ahora) => ahora || t);
  };
  const editar = useCallback((m: Mensaje) => { setEditando(m); setTexto(m.content); requestAnimationFrame(() => compositor.current?.enfocar()); }, []);
  const ultimaPregunta = mensajes?.findLast((m) => m.role === "user");
  const repetir = useCallback(() => { if (ultimaPregunta) void mandar(ultimaPregunta.content, { reemplazar: ultimaPregunta }); }, [ultimaPregunta, mandar]);

  // Un pedido escrito en Inicio o en el buscador llega por sessionStorage y se manda solo, una vez. Escucha también si el chat ya estaba abierto.
  const alDia = useRef(mandar);
  useEffect(() => { alDia.current = mandar; });
  useEffect(() => {
    const revisar = () => { const p = tomarPedido(agente); if (p) void alDia.current(p, { enNueva: true }); };
    const reloj = window.setTimeout(revisar, 0);
    window.addEventListener(EVENTO_PEDIDO, revisar);
    return () => { window.clearTimeout(reloj); window.removeEventListener(EVENTO_PEDIDO, revisar); };
  }, [agente]);

  const empezar = () => { cajon.current?.close(); setEditando(null); chat.empezar(); requestAnimationFrame(() => compositor.current?.enfocar()); };

  /* ── turnos: cada pregunta con lo que se le respondió ── */
  const turnos = useMemo(() => {
    const r: { pregunta: Mensaje | null; respuestas: Mensaje[] }[] = [];
    for (const m of mensajes ?? []) {
      if (m.role === "user") r.push({ pregunta: m, respuestas: [] });
      else if (r.length > 0) r[r.length - 1].respuestas.push(m);
      else r.push({ pregunta: null, respuestas: [m] });
    }
    return r;
  }, [mensajes]);
  const vacia = !chat.chatId && turnos.length === 0;
  const ultima = turnos.at(-1)?.respuestas.at(-1);
  const ideas = !turno && ultima ? seguir(ultima) : [];
  const titulo = chat.actual?.title;

  const exportar = async (formato: "pdf" | "txt") => {
    const r = await fetch(`/api/agents/${agente}/chat/export?chatId=${encodeURIComponent(chat.chatId ?? "")}&format=${formato}`).catch(() => null);
    if (!r?.ok) { avisar({ tipo: "error", titulo: "No pudimos exportar la conversación.", texto: ((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? "Revisa tu conexión e intenta de nuevo." }); return; }
    const url = URL.createObjectURL(await r.blob());
    const a = Object.assign(document.createElement("a"), { href: url, download: /filename="(.+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? `conversacion.${formato}` });
    a.click();
    URL.revokeObjectURL(url);
  };
  const mas: ItemMenu[] = [
    ...(chat.chatId && turnos.length > 0 ? [
      { etiqueta: "Cambiar el nombre", icono: Pencil, alElegir: () => setDialogo("nombre") },
      { etiqueta: "Descargar en PDF", icono: FileText, alElegir: () => void exportar("pdf"), deshabilitado: Boolean(turno) },
      { etiqueta: "Descargar como texto", icono: FileText, alElegir: () => void exportar("txt"), deshabilitado: Boolean(turno) },
    ] : []),
    { etiqueta: `Memoria de ${datos.nombre}`, icono: NotebookPen, alElegir: () => setDialogo("memoria") },
    ...(chat.chatId && turnos.length > 0 ? [{ etiqueta: "Eliminar conversación", icono: Trash2, peligro: true, alElegir: () => setDialogo("eliminar") }] : []),
  ];

  const lista = (
    <Conversaciones chats={chat.chats} fallo={chat.falloLista} alReintentar={chat.cargarLista} actual={chat.chatId} agente={agente} alEmpezar={empezar}
      alAbrir={(c) => { cajon.current?.close(); setEditando(null); if (c.agentId === agente) chat.abrir(c.id); else router.push(`/dashboard/asistente/${c.agentId}?c=${encodeURIComponent(c.id)}`); }} />
  );

  return (
    <div className="ch" data-lista={ancha && listaFija ? "" : undefined}>
      {ancha && listaFija && <aside className="ch-panel v-flota" aria-label="Tus conversaciones">{lista}</aside>}
      {!ancha && (
        <dialog ref={cajon} className="ch-panel ch-cajon" aria-label="Tus conversaciones" onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
          <div>{lista}</div>
        </dialog>
      )}

      <section className="ch-conv" aria-label={titulo ?? `Conversación con ${datos.nombre}`} data-vacia={vacia ? "" : undefined}
        onDragEnter={(e) => { if (conArchivos(e)) setArrastrando(true); }} onDragOver={(e) => { if (conArchivos(e)) e.preventDefault(); }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setArrastrando(false); }}
        onDrop={(e) => { if (!conArchivos(e)) return; e.preventDefault(); setArrastrando(false); agregar([...e.dataTransfer.files]); }}>
        <header className="ch-barra">
          <div className="ch-grupo">
            <span ref={barraIzq} className="ch-lamina v-flota" aria-hidden="true" />
            <Link href="/dashboard/asistente" className="ch-ic ch-volver" aria-label="Volver a los agentes"><ArrowLeft aria-hidden="true" /></Link>
            <button type="button" className="ch-ic" aria-label={ancha && listaFija ? "Ocultar tus conversaciones" : "Ver tus conversaciones"} title="Tus conversaciones" aria-expanded={ancha ? listaFija : undefined} aria-haspopup={ancha ? undefined : "dialog"} onClick={alternarLista}><PanelLeft aria-hidden="true" /></button>
            <MenuMas className="ch-agente" etiquetaAccesible={`${datos.nombre}, ${datos.oficio}. Cambiar de agente`}
              etiqueta={<><Sigilo agente={agente as AgenteId} ancho={30} /><span><h1>{datos.nombre}</h1><small>{titulo ?? datos.oficio}</small></span></>}
              items={AGENT_IDS.map((a) => ({ etiqueta: AGENTES[a as AgenteId].nombre, nota: AGENTES[a as AgenteId].oficio, icono: AGENTES[a as AgenteId].icono, href: `/dashboard/asistente/${a}` }))} />
          </div>
          <div className="ch-grupo">
            <span ref={barraDer} className="ch-lamina v-flota" aria-hidden="true" />
            {chat.propiedades.length > 1 && (
              <label className="ch-prop" title="La copropiedad de la que hablan">
                <Building2 aria-hidden="true" />
                <span>{chat.propiedades.find((p) => p.id === chat.propiedadId)?.name ?? "Todas"}</span>
                <ChevronDown aria-hidden="true" />
                <select aria-label="Copropiedad de la que hablan" value={chat.propiedadId} onChange={(e) => chat.elegirPropiedad(e.target.value)}>
                  <option value="">Todas (el agente pregunta cuál)</option>
                  {chat.propiedades.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </label>
            )}
            {!vacia && <button type="button" className="ch-ic" aria-label="Nueva conversación" title="Nueva conversación" onClick={empezar}><SquarePen aria-hidden="true" /></button>}
            <MenuMas className="ch-mas" etiquetaAccesible="Más opciones" etiqueta={<Ellipsis aria-hidden="true" />} items={mas} />
          </div>
        </header>

        <div ref={rollo} className="ch-rollo" onScroll={mirarFondo} tabIndex={-1}>
          {vacia ? (
            <div className="ch-bienv">
              <Sigilo agente={agente as AgenteId} ancho={68} />
              <h2>{chat.nombre ? `Hola, ${chat.nombre}. ` : ""}¿En qué te ayudo?</h2>
              <p>{AGENTS[agente].description}</p>
              <ul aria-label="Ideas para empezar">
                {SUGERENCIAS[agente].map((s) => (
                  <li key={s.titulo}><button type="button" className="v-luz" onClick={() => void mandar(s.prompt)}><b>{s.titulo}</b><span>{s.prompt}</span></button></li>
                ))}
              </ul>
              <GuiasDeAgente agente={agente as AgenteId} />
            </div>
          ) : chat.falloAlAbrir ? (
            <div className="ch-bienv"><h2>No pudimos abrir esta conversación</h2><p>{chat.falloAlAbrir}</p><p className="ch-botones"><Boton variante="secundario" onClick={chat.reintentarAbrir}>Reintentar</Boton><Boton onClick={empezar}>Nueva conversación</Boton></p></div>
          ) : chat.abriendo ? (
            <div className="ch-hilo ch-esq" role="status" aria-label="Abriendo la conversación"><i /><i /><i /><i /><i /></div>
          ) : (
            <div className="ch-hilo">
              {turnos.map((t, i) => {
                const final = i === turnos.length - 1;
                return (
                  <div key={t.pregunta?.id ?? `t${i}`} className="ch-turno" data-final={final ? "" : undefined}>
                    {t.pregunta && <Pregunta m={t.pregunta} alEditar={turno ? undefined : editar} />}
                    {t.respuestas.map((r, n) => {
                      const cierra = final && n === t.respuestas.length - 1;
                      return <Respuesta key={r.id} m={r} agente={agente as AgenteId} haciendo={cierra ? turno?.haciendo : undefined} alRepetir={cierra && !turno && t.pregunta ? repetir : undefined} />;
                    })}
                    {final && t.respuestas.length === 0 && (turno
                      ? <Respuesta m={ESPERA} agente={agente as AgenteId} haciendo={turno.haciendo} />
                      : <p className="ch-sin">Sin respuesta. <button type="button" onClick={repetir}>Preguntar otra vez</button></p>)}
                    {final && <TarjetasDeAcciones acciones={chat.acciones} alCambiar={chat.cambiarAccion} />}
                    {final && ideas.length > 0 && (
                      <ul className="ch-seguir" aria-label="Seguir con">{ideas.map((s) => <li key={s.titulo}><button type="button" onClick={() => void mandar(s.pedido)}>{s.titulo}</button></li>)}</ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {!abajo && !vacia && <button type="button" className="ch-abajo v-flota" aria-label="Ir al final" onClick={() => irAbajo()}><ArrowDown aria-hidden="true" /></button>}
        <Compositor ref={compositor} nombre={datos.nombre} texto={texto} alEscribir={setTexto} alEnviar={() => void enviarCuadro()} alDetener={chat.detener} respondiendo={Boolean(turno)}
          pendientes={pendientes} alAgregar={agregar} alGrabar={(f) => void grabada(f)} alQuitar={quitar} avisos={avisos} alCerrarAvisos={() => setAvisos([])} uso={chat.uso}
          editando={editando !== null} alDejarDeEditar={() => { setEditando(null); setTexto(""); }} />
        {arrastrando && <div className="ch-soltar v-flota" aria-hidden="true"><p>Suelta aquí tus archivos</p><span>PDF, Word, Excel, imágenes o audio</span></div>}
        <span className="k-sr" role="status">{turno ? `${datos.nombre} está respondiendo.` : ultima && !ultima.fallo ? "Respuesta lista." : ""}</span>
      </section>

      {dialogo === "nombre" && <CambiarNombre actual={titulo ?? ""} alCerrar={() => setDialogo(null)} alGuardar={(t) => chat.renombrar(chat.chatId ?? "", t)} />}
      {dialogo === "memoria" && <Memoria agente={agente} alCerrar={() => setDialogo(null)} />}
      <Modal abierto={dialogo === "eliminar"} alCerrar={() => setDialogo(null)} titulo={`¿Eliminar «${titulo ?? "esta conversación"}»?`}
        acciones={<>
          <Boton variante="secundario" onClick={() => setDialogo(null)}>Cancelar</Boton>
          <Boton variante="peligro" lleno onClick={async () => { setDialogo(null); const e = await chat.eliminar(chat.chatId ?? ""); avisar(e ? { tipo: "error", titulo: e } : { tipo: "ok", titulo: "Conversación eliminada." }); }}>Eliminar</Boton>
        </>}>
        <p>Se borran sus mensajes y no se puede deshacer. Las acciones que ya aprobaste se conservan.</p>
      </Modal>
    </div>
  );
}

const ESPERA: Mensaje = { id: "espera", role: "assistant", content: "", createdAt: "" };

function CambiarNombre({ actual, alCerrar, alGuardar }: { actual: string; alCerrar: () => void; alGuardar: (t: string) => Promise<string | null> }) {
  const [t, setT] = useState(actual);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const guardar = async () => { setGuardando(true); const e = await alGuardar(t); setGuardando(false); if (e) setError(e); else alCerrar(); };
  return (
    <Modal abierto alCerrar={alCerrar} titulo="Nombre de la conversación" icono={Pencil}
      acciones={<><Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton><Boton onClick={() => void guardar()} cargando={guardando} disabled={!t.trim()}>Guardar</Boton></>}>
      <form onSubmit={(e) => { e.preventDefault(); if (t.trim()) void guardar(); }}>
        <Entrada data-autofocus value={t} maxLength={80} aria-label="Nombre de la conversación" onChange={(e) => setT(e.target.value)} />
        {error && <p className="k-err" role="alert">{error}</p>}
      </form>
    </Modal>
  );
}

/** Lo que la persona quiere que un agente tenga siempre presente. */
function Memoria({ agente, alCerrar }: { agente: AgentId; alCerrar: () => void }) {
  const nombre = AGENTES[agente as AgenteId].nombre;
  const [t, setT] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    fetch(`/api/agents/${agente}/memory`).then((r) => (r.ok ? r.json() : Promise.reject(new Error()))).then((d) => setT(d.content ?? "")).catch(() => setError("No pudimos leer la memoria. Cierra e intenta de nuevo."));
  }, [agente]);
  const guardar = async () => {
    setGuardando(true);
    const r = await fetch(`/api/agents/${agente}/memory`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: t }) }).catch(() => null);
    setGuardando(false);
    if (r?.ok) { avisar({ tipo: "ok", titulo: `${nombre} lo tendrá en cuenta.` }); alCerrar(); }
    else setError(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? "No pudimos guardar. Revisa tu conexión e intenta de nuevo.");
  };
  return (
    <Modal abierto alCerrar={alCerrar} ancho={560} cerrarConVelo={false} titulo={`Lo que ${nombre} debe recordar`} icono={NotebookPen}
      acciones={<><Boton variante="secundario" onClick={alCerrar}>Cancelar</Boton><Boton onClick={() => void guardar()} cargando={guardando} disabled={t === null}>Guardar</Boton></>}>
      <p>Lo lee antes de cada respuesta, en todas tus conversaciones con {nombre}.</p>
      <AreaTexto data-autofocus rows={6} maxLength={10_000} value={t ?? ""} disabled={t === null} aria-label={`Memoria de ${nombre}`} placeholder="Por ejemplo: firmo como Ana Restrepo, administradora. Prefiero cartas cortas y en tono formal." onChange={(e) => setT(e.target.value)} />
      {error && <p className="k-err" role="alert">{error}</p>}
    </Modal>
  );
}
