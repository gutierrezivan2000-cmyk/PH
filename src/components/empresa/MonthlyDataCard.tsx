"use client";

import { useRef, useState } from "react";
import { upload as blobUpload } from "@vercel/blob/client";
import { idDeUsuarioActual, rutaDeSubidaActual } from "@/lib/blob-owner-client";
import { FalloDeCarga } from "@/components/dashboard/FalloDeCarga";
import { useDatos } from "@/components/dashboard/useDatos";
import { esWordAntiguo, mensajeDeWordAntiguo } from "@/lib/parsers/lectura";
import {
  limiteBytesPara,
  mensajeDeTamano,
  tipoDeArchivo,
  ACCEPT_ARCHIVOS,
  MAX_AUDIO_MB,
} from "@/lib/upload-limits";
import {
  AreaTexto,
  Aviso,
  Campo,
  Esqueleto,
  Estado,
  FilaArchivo,
  ListaArchivos,
  Panel,
  Selector,
  ZonaSubida,
  pesoLegible,
} from "@/components/kit";

type FileRef = { name: string; url: string; type: string; size: number };

const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const MAX_ARCHIVOS = 20;
type DatosDelMes = { files: FileRef[]; additionalText: string };

export function MonthlyDataCard({ propertyId }: { propertyId: string }) {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [uploading, setUploading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const years = [now.getFullYear(), now.getFullYear() - 1];

  /**
   * Cada guardado manda la lista COMPLETA de archivos, y el servidor borra los que ya no estén en ella. Por eso no se puede editar hasta
   * saber qué hay: antes, si esta lectura fallaba, la tarjeta se veía vacía y agregar un solo archivo borraba todos los del mes.
   */
  const ruta = `/api/empresa/properties/${propertyId}/monthly`;
  const mes = `${ruta}?month=${month}&year=${year}`;
  const guardado = useDatos<Partial<DatosDelMes>>(mes);
  // Lo editado en esta visita, por mes. La copia en `vivo` es la que se guarda: una subida de varios minutos no puede terminar
  // escribiendo encima de las notas que se redactaron mientras tanto (ni al revés).
  const [editado, setEditado] = useState<Record<string, DatosDelMes>>({});
  const vivo = useRef<Record<string, DatosDelMes>>({});
  const delServidor: DatosDelMes = {
    files: Array.isArray(guardado.datos?.files) ? guardado.datos.files : [],
    additionalText: guardado.datos?.additionalText || "",
  };
  const { files, additionalText } = editado[mes] ?? delServidor;

  const cambiar = (cambio: (d: DatosDelMes) => Partial<DatosDelMes>) => {
    const antes = vivo.current[mes] ?? delServidor;
    const nuevo = { ...antes, ...cambio(antes) };
    vivo.current[mes] = nuevo;
    setEditado((e) => ({ ...e, [mes]: nuevo }));
  };

  const persist = async () => {
    const datos = vivo.current[mes];
    if (!datos) return;
    setError("");
    try {
      const res = await fetch(ruta, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month, year, ...datos }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "No se pudo guardar.");
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    } catch {
      setError("Error de conexión al guardar.");
    }
  };

  const handleFiles = async (list: FileList | File[] | null) => {
    if (!list || list.length === 0) return;
    const seleccionados = Array.from(list);
    const caben = MAX_ARCHIVOS - files.length;

    // Todo se comprueba ANTES de subir: avisar después de esperar la subida entera era parte de lo que los usuarios reportaban como error.
    // El tope depende del tipo (una grabación de asamblea necesita mucho más que un PDF).
    const antiguo = seleccionados.find((f) => esWordAntiguo(f.name));
    const grande = seleccionados.find((f) => f.size > limiteBytesPara(f.name));
    if (antiguo || grande || seleccionados.length > caben) {
      setError(
        antiguo
          ? mensajeDeWordAntiguo(antiguo.name)
          : grande
            ? mensajeDeTamano(grande)
            : `Elegiste ${seleccionados.length} archivos y ${caben === 1 ? "cabe 1 más" : `caben ${caben} más`}: el máximo es ${MAX_ARCHIVOS} por mes.`
      );
      return;
    }

    setUploading(true);
    setError("");
    try {
      const added: FileRef[] = [];
      // El servidor solo autoriza rutas `subidas/<tu id>/…`: el id se resuelve una vez, no por archivo.
      const usuarioId = await idDeUsuarioActual();
      for (const file of seleccionados) {
        const result = await blobUpload(
          await rutaDeSubidaActual(file.name, `monthly/${propertyId}/${year}-${month}`, usuarioId),
          file,
          {
            access: "private",
            handleUploadUrl: "/api/upload/token",
            // El navegador deja el tipo vacío en muchas grabaciones, y llama «video» a un .webm o .mp4 de solo audio: con cualquiera de
            // los dos el servidor rechazaba la subida. `tipoDeArchivo` lo saca de la extensión.
            contentType: tipoDeArchivo(file),
            multipart: file.size > 10 * 1024 * 1024,
          }
        );
        added.push({ name: file.name, url: result.url, type: tipoDeArchivo(file), size: file.size });
      }
      cambiar((d) => ({ files: [...d.files, ...added].slice(0, MAX_ARCHIVOS) }));
      await persist();
    } catch {
      setError(
        `No se pudo subir el archivo. Revisa que sea un formato admitido y que la grabación no supere ${MAX_AUDIO_MB} MB.`
      );
    } finally {
      // La zona de subida del kit limpia su propio <input type="file">.
      setUploading(false);
    }
  };

  const removeFile = async (url: string) => {
    cambiar((d) => ({ files: d.files.filter((f) => f.url !== url) }));
    await persist();
  };

  const onNoteChange = (v: string) => {
    cambiar(() => ({ additionalText: v }));
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => {
      noteTimer.current = null;
      void persist();
    }, 700);
  };

  /** Lo que se acaba de escribir en este mes se guarda antes de pasar a otro: el temporizador es uno solo y se perdía. */
  const cambiarPeriodo = (aplicar: () => void) => {
    if (noteTimer.current) {
      clearTimeout(noteTimer.current);
      noteTimer.current = null;
      void persist();
    }
    aplicar();
  };

  const lleno = files.length >= MAX_ARCHIVOS;

  return (
    <Panel titulo="Datos del mes" nota="para la generación en lote" className="emp-mes">
      <style href="k-empresa-mes" precedence="default">{CSS_MES}</style>
      <div className="emp-mes-per">
        <Campo id={`mes-${propertyId}`} etiqueta="Mes">
          <Selector id={`mes-${propertyId}`} value={month} onChange={(e) => { const m = Number(e.target.value); cambiarPeriodo(() => setMonth(m)); }}>
            {MONTHS.map((m, i) => (
              <option key={i} value={i + 1}>{m}</option>
            ))}
          </Selector>
        </Campo>
        <Campo id={`anio-${propertyId}`} etiqueta="Año">
          <Selector id={`anio-${propertyId}`} value={year} onChange={(e) => { const a = Number(e.target.value); cambiarPeriodo(() => setYear(a)); }}>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </Selector>
        </Campo>
        <span className="emp-mes-ok" role="status">
          {saved && <Estado tipo="ok" tamLetra={14}>Guardado</Estado>}
        </span>
      </div>

      <p className="emp-mes-txt">
        Sube aquí los archivos de <strong>{MONTHS[month - 1].toLowerCase()} {year}</strong> de esta copropiedad
        (cartera, estados financieros, PQRS, actas previas…). Se usarán cuando generes en lote.
      </p>

      {error && <Aviso enLinea tipo="error" titulo={error} className="emp-mes-err" />}

      {guardado.cargando ? (
        <Esqueleto variante="bloque" etiquetaAccesible="Cargando los datos del mes…" />
      ) : !guardado.datos && guardado.fallo ? (
        <FalloDeCarga nivel={3} fallo={guardado.fallo} titulo="No pudimos cargar los datos de este mes." alReintentar={guardado.reintentar} />
      ) : (
        <>
          <ZonaSubida
            compacta
            multiple
            accept={ACCEPT_ARCHIVOS}
            deshabilitado={uploading || lleno}
            alElegir={(lista) => handleFiles(lista)}
            titulo={uploading ? "Subiendo…" : lleno ? "Máximo 20 archivos" : "Suelta aquí los archivos del mes"}
            texto={uploading || lleno ? undefined : "o haz clic para elegirlos."}
            formatos="PDF, Excel, Word, imágenes y audio · hasta 20 archivos"
            etiquetaAccesible={`Subir archivos de ${MONTHS[month - 1].toLowerCase()} ${year}`}
          />

          {files.length > 0 && (
            <ListaArchivos etiquetaAccesible={`Archivos de ${MONTHS[month - 1].toLowerCase()} ${year}`}>
              {files.map((f) => (
                <FilaArchivo
                  key={f.url}
                  nombre={f.name}
                  detalle={pesoLegible(f.size)}
                  estado="listo"
                  alQuitar={() => removeFile(f.url)}
                  etiquetaQuitar={`Quitar ${f.name}`}
                />
              ))}
            </ListaArchivos>
          )}

          <Campo
            id={`notas-${propertyId}`}
            etiqueta="Notas del mes"
            opcional
            ayuda="Se guardan solas mientras escribes."
            className="emp-mes-notas"
          >
            <AreaTexto
              id={`notas-${propertyId}`}
              value={additionalText}
              onChange={(e) => onNoteChange(e.target.value)}
              rows={3}
              placeholder="Ej.: aprobada cuota extraordinaria de $X; pendiente cambio de bomba…"
            />
          </Campo>
        </>
      )}
    </Panel>
  );
}

const CSS_MES = `
.emp-mes-per { display: flex; align-items: flex-end; gap: 0 12px; flex-wrap: wrap; }
.emp-mes-per > .k-fld { width: 180px; margin-bottom: 0; }
.emp-mes-per > .k-fld:nth-child(2) { width: 120px; }
.emp-mes-ok { align-self: center; min-height: 1.3em; margin-left: auto; }
.emp-mes-txt { margin: 18px 0; font-size: 15px; line-height: 1.45; color: var(--ink-2); max-width: 62ch; }
.emp-mes-txt strong { color: var(--ink); font-weight: 700; }
.emp-mes-err { margin-bottom: 16px; }
.emp-mes-notas { margin: 24px 0 0; }
@media (max-width: 860px) {
  .emp-mes-per { gap: 12px; }
  .emp-mes-per > .k-fld { flex: 1 1 120px; width: auto; }
  .emp-mes-per > .k-fld:nth-child(2) { width: auto; }
  .emp-mes-ok { flex: 1 1 100%; margin-left: 0; }
  .emp-mes-ok:empty { display: none; }
}
`;
