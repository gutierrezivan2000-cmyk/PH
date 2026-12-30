"use client";

import { ArrowUp, Plus, Square, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useImperativeHandle, useRef, useState, type ClipboardEvent, type KeyboardEvent, type Ref } from "react";
import type { UsoVista } from "@/components/agents/BarraDeUso";
import { AudioRecorder } from "@/components/dashboard/AudioRecorder";
import { TipoArchivo, tipoDeArchivo } from "@/components/kit";
import { useLente } from "@/components/kit/Vidrio";
import { cuandoSeLibera, mensajeDeAgotado } from "@/lib/uso-chat";
import { ACEPTA, peso } from "./archivos";
import type { Pendiente } from "./useChatDeAgente";

const DONDE: Record<UsoVista["ventana"], string> = { sesion: "en esta sesión de 5 horas", semana: "esta semana", mes: "este mes" };

/** Lo que queda de uso, como un anillo que se vacía. El detalle sale al tocarlo; solo ocupa una línea cuando de verdad queda poco. */
function Uso({ uso }: { uso: UsoVista }) {
  const [abierto, setAbierto] = useState(false);
  const p = Math.max(0, Math.min(100, uso.porcentajeRestante));
  return (
    <span className="ch-uso" data-poco={p <= 20 || undefined}>
      <button type="button" onClick={() => setAbierto((v) => !v)} onBlur={() => setAbierto(false)} aria-expanded={abierto} aria-label={`Te queda ${p} % de uso ${DONDE[uso.ventana]}`}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="9" pathLength={100} strokeDasharray={`${p} 100`} /></svg>
        {p <= 20 && <b>{p} %</b>}
      </button>
      {abierto && <span className="ch-uso-d" role="status"><b>{p} %</b> de uso disponible {DONDE[uso.ventana]}. Se renueva {cuandoSeLibera(new Date(uso.renovaEn), new Date())}.</span>}
    </span>
  );
}

export type ManejoDelCompositor = { enfocar: () => void };

export function Compositor({ ref, nombre, texto, alEscribir, alEnviar, alDetener, respondiendo, pendientes, alAgregar, alGrabar, alQuitar, avisos, alCerrarAvisos, uso, editando, alDejarDeEditar }: {
  ref?: Ref<ManejoDelCompositor>;
  nombre: string;
  texto: string;
  alEscribir: (t: string) => void;
  alEnviar: () => void;
  alDetener: () => void;
  respondiendo: boolean;
  pendientes: Pendiente[];
  alAgregar: (f: File[]) => void;
  alGrabar: (f: File) => void;
  alQuitar: (id: string) => void;
  avisos: string[];
  alCerrarAvisos: () => void;
  uso: UsoVista | null;
  editando: boolean;
  alDejarDeEditar: () => void;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const campo = useRef<HTMLTextAreaElement>(null);
  const selector = useRef<HTMLInputElement>(null);
  const [grabando, setGrabando] = useState(false);
  useLente(caja, { bisel: 22, fuerza: 54, desenfoque: 4 });
  useImperativeHandle(ref, () => ({ enfocar: () => { const c = campo.current; c?.focus(); c?.setSelectionRange(c.value.length, c.value.length); } }), []);

  // El cuadro crece con lo que se escribe, hasta un tope; de ahí en adelante se desplaza por dentro.
  useEffect(() => {
    const c = campo.current;
    if (!c) return;
    c.style.height = "0px";
    c.style.height = `${Math.min(c.scrollHeight, 220)}px`;
  }, [texto, grabando]);

  const agotado = uso?.agotado === true;
  const listo = !agotado && (texto.trim().length > 0 || pendientes.length > 0);

  const tecla = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Escape" && editando) { e.preventDefault(); alDejarDeEditar(); return; }
    // En el teléfono Intro baja de línea, como en cualquier chat; se envía con el botón.
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || window.matchMedia("(pointer: coarse)").matches) return;
    e.preventDefault();
    if (listo && !respondiendo) alEnviar();
  };
  const pegar = (e: ClipboardEvent) => {
    const archivos = [...e.clipboardData.files];
    if (archivos.length === 0) return;
    e.preventDefault();
    const hora = new Date().toTimeString().slice(0, 8).replaceAll(":", "-");
    alAgregar(archivos.map((f, i) => (f.name === "image.png" ? new File([f], `captura-${hora}${i ? `-${i}` : ""}.png`, { type: f.type }) : f)));
  };

  if (agotado && uso) {
    return (
      <div className="ch-comp">
        <div ref={caja} className="ch-caja v-flota ch-agotado" role="status">
          <p>{mensajeDeAgotado({ ...uso, renovaEn: new Date(uso.renovaEn) }, new Date())}</p>
          <Link className="k-btn k-40" href="/dashboard/suscripcion">Ver planes</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="ch-comp">
      <div ref={caja} className="ch-caja v-flota">
        {editando && (
          <p className="ch-editando">Estás cambiando un mensaje. Lo que vino después se reemplaza.
            <button type="button" onClick={alDejarDeEditar}>Cancelar</button>
          </p>
        )}
        {avisos.length > 0 && (
          <div className="ch-avisos" role="alert">
            <ul>{avisos.map((a) => <li key={a}>{a}</li>)}</ul>
            <button type="button" className="ch-ic" aria-label="Cerrar el aviso" onClick={alCerrarAvisos}><X aria-hidden="true" /></button>
          </div>
        )}
        {pendientes.length > 0 && (
          <ul className="ch-pend" aria-label="Archivos por enviar">
            {pendientes.map((p) => (
              <li key={p.id} data-img={p.vista ? "" : undefined}>
                {p.vista
                  // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:), no optimizable
                  ? <img src={p.vista} alt={p.file.name} />
                  : <><TipoArchivo>{tipoDeArchivo(p.file.name)}</TipoArchivo><span><b title={p.file.name}>{p.file.name}</b><small>{peso(p.file.size)}</small></span></>}
                <button type="button" aria-label={`Quitar ${p.file.name}`} onClick={() => alQuitar(p.id)}><X aria-hidden="true" /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="ch-fila">
          <input ref={selector} type="file" multiple hidden accept={ACEPTA} onChange={(e) => { alAgregar([...(e.target.files ?? [])]); e.target.value = ""; }} />
          {!grabando && <button type="button" className="ch-ic" aria-label="Adjuntar archivos" title="Adjuntar archivos" onClick={() => selector.current?.click()}><Plus aria-hidden="true" /></button>}
          {!grabando && (
            <textarea ref={campo} rows={1} value={texto} maxLength={12_000} aria-label={`Mensaje para ${nombre}`} placeholder={`Escríbele a ${nombre}`}
              onChange={(e) => alEscribir(e.target.value)} onKeyDown={tecla} onPaste={pegar} />
          )}
          <span className="ch-der">
            {uso && !grabando && <Uso uso={uso} />}
            <AudioRecorder alGrabar={setGrabando} onRecorded={alGrabar} disabled={respondiendo} />
            {!grabando && (respondiendo
              ? <button type="button" className="ch-ir" data-parar="" aria-label="Detener la respuesta" title="Detener" onClick={alDetener}><Square aria-hidden="true" /></button>
              : <button type="button" className="ch-ir" aria-label={editando ? "Guardar y enviar" : "Enviar"} title="Enviar" disabled={!listo} onClick={alEnviar}><ArrowUp aria-hidden="true" /></button>)}
          </span>
        </div>
      </div>
      <p className="ch-nota">{nombre} puede equivocarse: revisa la norma que cita.</p>
    </div>
  );
}
