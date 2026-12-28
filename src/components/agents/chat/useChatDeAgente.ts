"use client";

import { upload } from "@vercel/blob/client";
import { signOut, useSession } from "next-auth/react";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AccionUI } from "@/components/agents/TarjetasDeAcciones";
import type { UsoVista } from "@/components/agents/BarraDeUso";
import { propiedadRecordada, recordarPropiedad } from "@/components/dashboard/propiedadElegida";
import { avisar } from "@/components/kit";
import type { AgentId } from "@/lib/agents";
import { deleteAudio } from "@/lib/audio-storage";
import { idDeUsuarioActual, rutaDeSubidaActual } from "@/lib/blob-owner-client";
import { tipoDeArchivo } from "@/lib/upload-limits";
import { leerEventos } from "./sse";

const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

export type Archivo = { name: string; url: string; type: string; size: number; generado?: boolean };
export type Pendiente = { id: string; file: File; vista?: string; persistedId?: string };
export type Mensaje = {
  id: string;
  role: "user" | "assistant";
  content: string;
  attachments?: Archivo[] | null;
  createdAt: string;
  /** Lo que el agente fue consultando para responder (solo mientras la pantalla está abierta). */
  pasos?: string[];
  /** El mensaje no se pudo atender: qué pasó y si se arregla con un plan. */
  fallo?: { texto: string; planes: boolean };
};
export type Conversacion = { id: string; agentId: AgentId; title: string; updatedAt: string };

/** Qué está haciendo (en gerundio, mientras pasa) y cómo queda dicho después. */
const PASOS: Record<string, [string, string]> = {
  consultar_guia: ["Revisando su guía", "Revisó su guía"],
  consultar_operacion: ["Mirando los datos de la copropiedad", "Miró los datos de la copropiedad"],
  guardar_en_memoria: ["Guardándolo en la memoria", "Lo guardó en la memoria"],
  proponer_accion: ["Preparando la acción", "Preparó una acción"],
  generar_hoja_de_calculo: ["Armando el Excel", "Armó un Excel"],
  generar_documento_word: ["Escribiendo el Word", "Escribió un Word"],
  generar_pdf: ["Armando el PDF", "Armó un PDF"],
};

type Turno = { haciendo: string };
type Envio = { texto: string; pendientes?: Pendiente[]; archivos?: Archivo[]; reemplazar?: Mensaje; /** En una conversación nueva, sin importar cuál esté abierta. */ enNueva?: boolean };

const nuevoId = (() => { let n = 0; return (p: string) => `${p}-${Date.now()}-${++n}`; })();
const mensajeDe = async (r: Response, porDefecto: string) => ((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? porDefecto;

/**
 * El estado de las conversaciones con un agente.
 *
 * Los mensajes viven en `hilos`, por conversación: cambiar a otra mientras el agente responde no mezcla ni pierde nada, y al volver la
 * respuesta sigue escribiéndose donde iba. Qué conversación se ve lo dice la dirección (`?c=<id>`): recargar no la cierra, «atrás» vuelve a
 * la anterior y se puede guardar el enlace.
 */
export function useChatDeAgente(agente: AgentId) {
  const { data: session } = useSession();
  const ruta = usePathname();
  const busqueda = useSearchParams();
  const chatId = busqueda.get("c");
  // Una conversación nueva ya tiene el identificador con el que se guardará: la dirección se fija al enviar, por la acción de la persona, y
  // no cuando contesta el servidor (que podía llegar justo cuando ya estaba abriendo otra pantalla y la devolvía).
  const [borrador, setBorrador] = useState(() => crypto.randomUUID());
  const clave = chatId ?? borrador;
  const claveVisible = useRef(clave);
  useEffect(() => { claveVisible.current = clave; }, [clave]);

  const [hilos, setHilos] = useState<Record<string, Mensaje[]>>({});
  const [turnos, setTurnos] = useState<Record<string, Turno>>({});
  const [falloAlAbrir, setFalloAlAbrir] = useState<{ clave: string; texto: string } | null>(null);
  const [intento, setIntento] = useState(0);
  const [chats, setChats] = useState<Conversacion[] | null>(null);
  const [falloLista, setFalloLista] = useState(false);
  const [acciones, setAcciones] = useState<Record<string, AccionUI[]>>({});
  const [uso, setUso] = useState<UsoVista | null>(null);
  const [propiedades, setPropiedades] = useState<{ id: string; name: string }[]>([]);
  const [propiedadId, setPropiedadId] = useState("");
  const cortes = useRef(new Map<string, AbortController>());
  const conocidos = useRef(new Set<string>());

  const mensajes = hilos[clave];
  const turno = turnos[clave];

  /* ── carga inicial ── */
  const cargarUso = useCallback(() => {
    fetch("/api/agents/usage")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => {
        setUso(d?.chat && !d.chat.ilimitado ? (d.chat as UsoVista) : null);
      })
      .catch(() => { /* sin anillo de uso; el servidor aplica el tope igual */ });
  }, []);
  useEffect(() => { cargarUso(); }, [cargarUso]);

  // Con el uso agotado se vuelve a mirar cuando llega la hora en que vuelve, y al regresar a la pestaña: el cuadro se desbloquea solo.
  useEffect(() => {
    if (!uso?.agotado) return;
    const falta = new Date(uso.renovaEn).getTime() - Date.now();
    const reloj = window.setTimeout(cargarUso, falta > 0 ? Math.min(falta + 1000, 2_147_000_000) : 30_000);
    const alVolver = () => { if (document.visibilityState === "visible") cargarUso(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { window.clearTimeout(reloj); document.removeEventListener("visibilitychange", alVolver); };
  }, [uso?.agotado, uso?.renovaEn, cargarUso]);

  const cargarLista = useCallback(() => {
    setFalloLista(false);
    fetch("/api/agents/chats")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { chats: Conversacion[] }) => setChats(d.chats))
      .catch(() => setFalloLista(true));
  }, []);
  useEffect(() => { cargarLista(); }, [cargarLista]);

  useEffect(() => {
    if (DEMO) return;
    fetch("/api/properties")
      .then((r) => (r.ok ? r.json() : []))
      .then((lista: { id: string; name: string }[]) => {
        if (!Array.isArray(lista)) return;
        setPropiedades(lista.map((p) => ({ id: p.id, name: p.name })));
        // La que se venía usando en otras pantallas, o la única que haya. Con varias y sin pista no se adivina: el agente pregunta.
        const recordada = propiedadRecordada();
        setPropiedadId((actual) => actual || (lista.length === 1 ? lista[0].id : (lista.find((p) => p.id === recordada)?.id ?? "")));
      })
      .catch(() => {});
  }, []);

  /* ── abrir una conversación ── */
  useEffect(() => {
    if (!chatId || conocidos.current.has(chatId)) return;
    let vigente = true;
    fetch(`/api/agents/${agente}/chat?chatId=${encodeURIComponent(chatId)}`)
      .then(async (r) => (r.ok ? r.json() : Promise.reject(new Error(r.status === 404 ? "Esa conversación ya no existe." : await mensajeDe(r, "No pudimos abrir la conversación.")))))
      .then((d: { messages: Mensaje[]; propertyId: string | null }) => {
        if (!vigente) return;
        conocidos.current.add(chatId);
        setFalloAlAbrir(null);
        setHilos((h) => ({ ...h, [chatId]: d.messages }));
        if (d.propertyId) setPropiedadId(d.propertyId);
      })
      .catch((e: Error) => { if (vigente) setFalloAlAbrir({ clave: chatId, texto: e.message === "Failed to fetch" ? "No hay conexión." : e.message }); });
    if (!DEMO) {
      fetch(`/api/agents/actions?chatId=${encodeURIComponent(chatId)}`)
        .then((r) => r.json())
        .then((d) => { if (vigente && Array.isArray(d.acciones)) setAcciones((a) => ({ ...a, [chatId]: d.acciones })); })
        .catch(() => {});
    }
    return () => { vigente = false; };
  }, [chatId, agente, intento]);

  const abrir = useCallback((id: string) => { window.history.pushState(null, "", `${ruta}?c=${encodeURIComponent(id)}`); }, [ruta]);
  const empezar = useCallback(() => {
    setBorrador(crypto.randomUUID());
    if (new URLSearchParams(window.location.search).has("c")) window.history.pushState(null, "", ruta);
  }, [ruta]);

  const elegirPropiedad = useCallback((id: string) => { setPropiedadId(id); if (id) recordarPropiedad(id); }, []);

  /* ── enviar ── */
  const enviar = async ({ texto, pendientes = [], archivos, reemplazar, enNueva }: Envio): Promise<boolean> => {
    const k = enNueva ? crypto.randomUUID() : clave;
    const esNueva = !conocidos.current.has(k);
    if ((!texto && pendientes.length === 0 && !archivos?.length) || turnos[k] || uso?.agotado) return false;
    const corte = new AbortController();
    cortes.current.set(k, corte);
    const enTurno = (haciendo: string) => setTurnos((t) => ({ ...t, [k]: { haciendo } }));
    const enHilo = (f: (m: Mensaje[]) => Mensaje[]) => setHilos((h) => ({ ...h, [k]: f(h[k] ?? []) }));
    enTurno(pendientes.length > 0 ? "Subiendo archivos" : "Pensando");

    let subidos = archivos ?? [];
    if (pendientes.length > 0) {
      try {
        const yo = await idDeUsuarioActual(session?.user?.id);
        for (const [i, p] of pendientes.entries()) {
          if (pendientes.length > 1) enTurno(`Subiendo ${i + 1} de ${pendientes.length}`);
          const tipo = tipoDeArchivo(p.file);
          const r = await upload(await rutaDeSubidaActual(p.file.name, "agent-files", yo), p.file, { access: "private", handleUploadUrl: "/api/upload/token", contentType: tipo, abortSignal: corte.signal });
          subidos = [...subidos, { name: p.file.name, url: r.url, type: tipo, size: p.file.size }];
        }
      } catch {
        // No se pudo subir: el texto y los archivos siguen en el cuadro para volver a intentarlo.
        cortes.current.delete(k);
        setTurnos((t) => { const { [k]: _fuera, ...r } = t; return r; });
        if (!corte.signal.aborted) avisar({ tipo: "error", titulo: "No pudimos subir tus archivos.", texto: "Revisa tu conexión y envía de nuevo: siguen en el cuadro." });
        return false;
      }
      for (const p of pendientes) if (p.persistedId) deleteAudio(p.persistedId).catch(() => {});
      enTurno("Pensando");
    }

    const mio: Mensaje = { id: nuevoId("mio"), role: "user", content: texto, attachments: subidos.length > 0 ? subidos : null, createdAt: new Date().toISOString() };
    const previos = hilos[k] ?? [];
    const corteEn = reemplazar ? previos.findIndex((m) => m.id === reemplazar.id) : -1;
    const base = corteEn >= 0 ? previos.slice(0, corteEn) : previos;
    enHilo(() => [...base, mio]);
    if (reemplazar) setAcciones((a) => ({ ...a, [k]: (a[k] ?? []).map((x) => (x.estado === "pendiente" ? { ...x, estado: "rechazada" as const } : x)) }));

    // La respuesta se acumula y se pinta como mucho una vez por cuadro: con texto a toda velocidad, pintar cada trozo trababa la pantalla.
    const suya: Mensaje = { id: nuevoId("suya"), role: "assistant", content: "", createdAt: new Date().toISOString(), pasos: [] };
    let cuadro = 0;
    const pintar = () => {
      cuadro = 0;
      const foto = { ...suya, pasos: [...(suya.pasos ?? [])], attachments: suya.attachments ? [...suya.attachments] : null };
      enHilo((m) => (m.some((x) => x.id === suya.id) ? m.map((x) => (x.id === suya.id ? foto : x)) : [...m, foto]));
    };
    const pronto = () => { cuadro ||= requestAnimationFrame(pintar); };
    const falla = (textoDelFallo: string, planes = false) => { suya.fallo = { texto: textoDelFallo, planes }; pintar(); };

    // Un mensaje que nunca llegó a guardarse (identificador provisional) no existe en el servidor: se manda como nuevo.
    if (esNueva) {
      conocidos.current.add(k);
      window.history[enNueva ? "pushState" : "replaceState"](null, "", `${ruta}?c=${k}`);
    }
    const guardado = reemplazar && !/^(mio|suya)-/.test(reemplazar.id) ? reemplazar.id : undefined;
    try {
      const res = await fetch(`/api/agents/${agente}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: corte.signal,
        body: JSON.stringify({
          ...(esNueva ? { nuevoChatId: k } : { chatId: k }),
          propertyId: propiedadId || undefined,
          message: texto || "Revisa lo que te adjunto.",
          attachments: subidos,
          reemplazarDesde: guardado,
          // En el demo no hay base de datos: el navegador lleva el hilo para que la conversación tenga memoria.
          ...(DEMO ? { history: base.slice(-20).map((m) => ({ role: m.role, content: m.content })) } : {}),
        }),
      });
      if (!res.ok || !res.body) {
        const d = (await res.json().catch(() => ({}))) as { error?: string; code?: string; uso?: { ventana?: UsoVista["ventana"]; renovaEn?: string } };
        if (d.code === "session_stale") { await signOut({ callbackUrl: "/login" }); return true; }
        // No llegó a crearse: el siguiente intento la crea, y recargar no debe buscar una conversación que no existe.
        if (esNueva) { conocidos.current.delete(k); if (claveVisible.current === k) window.history.replaceState(null, "", ruta); setBorrador((b) => (claveVisible.current === k ? k : b)); }
        if (d.uso?.renovaEn) setUso({ porcentajeRestante: 0, ventana: d.uso.ventana ?? "sesion", renovaEn: d.uso.renovaEn, agotado: true });
        falla(d.error ?? "No pudimos enviar tu mensaje. Intenta de nuevo.", d.code === "subscription_required" || d.code === "agent_locked" || /elige un plan/i.test(d.error ?? ""));
        return true;
      }
      for await (const { tipo, datos } of leerEventos(res.body)) {
        if (tipo === "meta") {
          if (typeof datos.mensajeId === "string") { const suId = datos.mensajeId; const viejo = mio.id; mio.id = suId; enHilo((m) => m.map((x) => (x.id === viejo ? { ...x, id: suId } : x))); }
          const ahora = new Date().toISOString();
          setChats((c) => {
            const este = c?.find((x) => x.id === k) ?? { id: k, agentId: agente, title: String(datos.title ?? "Nueva conversación"), updatedAt: ahora };
            return [{ ...este, updatedAt: ahora }, ...(c ?? []).filter((x) => x.id !== k)];
          });
        } else if (tipo === "delta") {
          suya.content += String(datos.text ?? "");
          pronto();
        } else if (tipo === "herramienta") {
          const [haciendo, hecho] = PASOS[String(datos.nombre)] ?? ["Trabajando en eso", ""];
          enTurno(haciendo);
          if (hecho && !suya.pasos!.includes(hecho)) suya.pasos!.push(hecho);
          pronto();
        } else if (tipo === "accion") {
          const a = datos as unknown as Omit<AccionUI, "estado">;
          setAcciones((x) => ({ ...x, [k]: [...(x[k] ?? []).filter((y) => y.id !== a.id), { ...a, estado: "pendiente" }] }));
        } else if (tipo === "archivo") {
          suya.attachments = [...(suya.attachments ?? []), datos as unknown as Archivo];
          pronto();
        } else if (tipo === "error") {
          falla(String(datos.error ?? "El servicio de IA falló. Intenta de nuevo."));
        } else if (tipo === "uso") {
          const u = datos as unknown as Omit<UsoVista, "agotado">;
          setUso({ ...u, agotado: u.porcentajeRestante <= 0 });
        } else if (tipo === "title_update") {
          const titulo = String(datos.title ?? "");
          if (titulo) setChats((c) => c?.map((x) => (x.id === k ? { ...x, title: titulo } : x)) ?? c);
        } else if (tipo === "done") {
          // Con la respuesta entera ya no hay nada que detener, aunque falte el título: se suelta el cuadro.
          setTurnos((t) => { const { [k]: _fuera, ...r } = t; return r; });
        }
      }
      if (!suya.content && !suya.attachments?.length && !suya.fallo) falla("No llegó respuesta. Intenta de nuevo.");
    } catch {
      if (corte.signal.aborted) {
        if (suya.content) { suya.content += "\n\n*Respuesta detenida.*"; pintar(); }
      } else falla("Se perdió la conexión. Intenta de nuevo.");
    } finally {
      if (cuadro) { cancelAnimationFrame(cuadro); pintar(); }
      cortes.current.delete(k);
      setTurnos((t) => { const { [k]: _fuera, ...r } = t; return r; });
    }
    return true;
  };

  /** Corta la respuesta en curso. Salir de la pantalla NO la corta: el agente termina y queda guardada. */
  const detener = useCallback(() => { cortes.current.get(claveVisible.current)?.abort(); }, []);

  /* ── administrar ── */
  const renombrar = async (id: string, titulo: string): Promise<string | null> => {
    const c = chats?.find((x) => x.id === id);
    const r = await fetch(`/api/agents/${c?.agentId ?? agente}/chats`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chatId: id, title: titulo }) }).catch(() => null);
    if (!r) return "No hay conexión. Intenta de nuevo.";
    if (!r.ok) return mensajeDe(r, "No pudimos cambiar el nombre.");
    const { title } = (await r.json()) as { title: string };
    setChats((l) => l?.map((x) => (x.id === id ? { ...x, title } : x)) ?? l);
    return null;
  };
  const eliminar = async (id: string): Promise<string | null> => {
    const c = chats?.find((x) => x.id === id);
    const r = await fetch(`/api/agents/${c?.agentId ?? agente}/chats?chatId=${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => null);
    if (!r) return "No hay conexión. Intenta de nuevo.";
    if (!r.ok) return mensajeDe(r, "No pudimos eliminar la conversación.");
    cortes.current.get(id)?.abort();
    setChats((l) => l?.filter((x) => x.id !== id) ?? l);
    if (claveVisible.current === id) { setBorrador(crypto.randomUUID()); window.history.replaceState(null, "", ruta); }
    return null;
  };

  return {
    chatId, clave, mensajes, turno, enviar, detener, abrir, empezar,
    abriendo: Boolean(chatId) && !mensajes && falloAlAbrir?.clave !== chatId,
    falloAlAbrir: falloAlAbrir && falloAlAbrir.clave === chatId ? falloAlAbrir.texto : null,
    reintentarAbrir: () => { setFalloAlAbrir(null); setIntento((n) => n + 1); },
    chats, falloLista, cargarLista, renombrar, eliminar,
    actual: chats?.find((c) => c.id === chatId) ?? null,
    acciones: acciones[clave] ?? [],
    cambiarAccion: (id: string, parche: Partial<AccionUI>) => setAcciones((a) => ({ ...a, [clave]: (a[clave] ?? []).map((x) => (x.id === id ? { ...x, ...parche } : x)) })),
    uso, propiedades, propiedadId, elegirPropiedad,
    nombre: session?.user?.name?.trim().split(/\s+/)[0] ?? "",
  };
}

export type ChatDeAgenteEstado = ReturnType<typeof useChatDeAgente>;
