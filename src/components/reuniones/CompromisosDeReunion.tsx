"use client";

import { ListChecks } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { pedirJSON, URL_CALENDARIO } from "@/components/dashboard/datosIndice";
import { conPropiedad } from "@/components/dashboard/propiedadElegida";
import { AreaTexto, Aviso, Boton, BotonFila, Campo, Entrada, Estado, Modal, Panel, Tabla, avisar } from "@/components/kit";
import { fechaEnBogota } from "@/lib/dias-habiles";
import { ErrorApi, llevarCompromiso } from "@/lib/meetings/cliente";
import { claveDeCompromiso, fechaDeCompromiso } from "@/lib/meetings/compromisos";
import type { Ficha, ReunionDetalle } from "@/lib/meetings/dto";
import { fechaLarga } from "@/lib/meetings/formato";

type Compromiso = Ficha["compromisos"][number];

const SinDefinir = ({ texto }: { texto: string }) => <span className="re-res-nada">{texto}</span>;

/**
 * Los compromisos de la reunión. Cada uno se puede llevar a la Bitácora con su fecha: antes quedaban solo aquí y para que alguien los
 * recordara había que copiarlos a mano. La persona confirma el texto y la fecha; lo que se dijo («la próxima semana») no siempre es una.
 */
export function CompromisosDeReunion({ meeting, compromisos, minuto }: { meeting: ReunionDetalle["meeting"]; compromisos: Compromiso[]; minuto: (segundos: number) => ReactNode }) {
  // Las claves de la Bitácora: dicen cuáles ya se llevaron, también en otra visita. null = todavía no se sabe.
  const [llevados, setLlevados] = useState<Set<string> | null>(null);
  const [elegido, setElegido] = useState<Compromiso | null>(null);
  const [titulo, setTitulo] = useState("");
  const [fecha, setFecha] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    void pedirJSON<{ items?: { key: string }[] }>(URL_CALENDARIO).then((r) => {
      if (vivo) setLlevados(new Set((r?.items ?? []).map((i) => i.key)));
    });
    return () => {
      vivo = false;
    };
  }, []);

  const clave = (c: Compromiso) => claveDeCompromiso(meeting.id, c.texto);

  const abrir = (c: Compromiso) => {
    setTitulo(c.texto.slice(0, 200));
    setFecha(fechaDeCompromiso(c.fecha, fechaEnBogota(new Date(meeting.date))) ?? "");
    setDescripcion(
      [
        `Compromiso de la reunión «${meeting.title}» del ${fechaLarga(meeting.date)}.`,
        c.responsable ? `Responsable: ${c.responsable}.` : "",
        c.fecha ? `Plazo que se dijo: ${c.fecha}.` : "",
      ].filter(Boolean).join(" "),
    );
    setError("");
    setElegido(c);
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (!elegido || guardando) return;
    if (!titulo.trim() || !fecha) {
      setError("Escribe qué hay que hacer y para cuándo.");
      return;
    }
    setGuardando(true);
    setError("");
    try {
      await llevarCompromiso({
        propertyId: meeting.propertyId,
        title: titulo.trim(),
        description: descripcion.trim() || undefined,
        dueDate: fecha,
        compromiso: { meetingId: meeting.id, texto: elegido.texto },
      });
      avisar({ tipo: "ok", titulo: "Ya está en la Bitácora.", texto: meeting.propertyName, accion: { etiqueta: "Ver la Bitácora", href: conPropiedad("/dashboard/calendario", meeting.propertyId) } });
    } catch (err) {
      // Ya se había llevado (desde otra pestaña u otra visita): se marca y listo.
      if (!(err instanceof ErrorApi && err.status === 409)) {
        setError(err instanceof ErrorApi ? err.message : "No pudimos guardarlo. Inténtalo de nuevo.");
        setGuardando(false);
        return;
      }
      avisar({ tipo: "info", titulo: "Ese compromiso ya estaba en la Bitácora." });
    }
    const hecha = clave(elegido);
    setLlevados((s) => new Set(s).add(hecha));
    setGuardando(false);
    setElegido(null);
    void pedirJSON(URL_CALENDARIO, { fresco: true }); // el conteo del menú
  };

  return (
    <Panel titulo="Compromisos" icono={ListChecks} tono="slate" nota={`${compromisos.length}`}>
      <Tabla
        etiquetaAccesible="Compromisos de la reunión"
        filas={compromisos}
        claveFila={(c) => c.id}
        columnas={[
          { id: "id", titulo: "N.º", ancho: "52px", principal: true, claseCelda: "k-c-id", celda: (c) => c.id },
          { id: "texto", titulo: "Compromiso", ancho: "minmax(0, 4fr)", celda: (c) => c.texto },
          { id: "responsable", titulo: "Responsable", ancho: "minmax(0, 1.5fr)", celda: (c) => c.responsable || <SinDefinir texto="Sin definir" /> },
          { id: "fecha", titulo: "Fecha", ancho: "minmax(0, 1.3fr)", celda: (c) => c.fecha || <SinDefinir texto="Sin fecha" /> },
          { id: "minuto", titulo: "Minuto", ancho: "auto", celda: (c) => minuto(c.t) },
          {
            id: "bitacora",
            titulo: "Bitácora",
            tituloOculto: true,
            ancho: "auto",
            alinear: "fin",
            claseCelda: "k-td-acc",
            celda: (c) =>
              llevados?.has(clave(c)) ? (
                <Estado tipo="ok" tamLetra={14}>En la Bitácora</Estado>
              ) : (
                <BotonFila onClick={() => abrir(c)} disabled={llevados === null} aria-label={`Llevar a la Bitácora: ${c.texto}`}>
                  Llevar a la Bitácora
                </BotonFila>
              ),
          },
        ]}
      />

      <Modal
        abierto={elegido !== null}
        alCerrar={() => !guardando && setElegido(null)}
        titulo="Llevar el compromiso a la Bitácora"
        ancho={560}
        cerrarConVelo={false}
        acciones={
          <>
            <Boton variante="secundario" onClick={() => setElegido(null)} disabled={guardando}>
              Cancelar
            </Boton>
            <Boton type="submit" form="re-form-compromiso" cargando={guardando} textoCargando="Guardando…" flecha="crea">
              Guardar en la Bitácora
            </Boton>
          </>
        }
      >
        <form id="re-form-compromiso" onSubmit={guardar} noValidate className="re-modal-campos">
          <Campo id="re-c-titulo" etiqueta="Qué hay que hacer">
            <AreaTexto id="re-c-titulo" value={titulo} rows={2} maxLength={200} onChange={(e) => setTitulo(e.target.value)} />
          </Campo>
          <Campo
            id="re-c-fecha"
            etiqueta="Para cuándo"
            ayuda={elegido?.fecha ? `En la reunión se dijo: «${elegido.fecha}».` : "En la reunión no se dijo una fecha."}
          >
            <Entrada id="re-c-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} data-autofocus />
          </Campo>
          <Campo id="re-c-detalle" etiqueta="Detalle" opcional>
            <AreaTexto id="re-c-detalle" value={descripcion} rows={3} maxLength={2000} onChange={(e) => setDescripcion(e.target.value)} />
          </Campo>
          {error && <Aviso enLinea tipo="error" titulo={error} />}
        </form>
      </Modal>
    </Panel>
  );
}
