import { unir } from "./util";

/** Cómo está una ventana: encendida = hecho; apagada = pendiente; alerta = vencido; futura = ese mes no toca nada. */
export type LuzDeVentana = "encendida" | "apagada" | "alerta" | "futura";
export type Ventana = { luz: LuzDeVentana; titulo: string };

const PALABRA: Record<LuzDeVentana, string> = { encendida: "hecho", apagada: "pendiente", alerta: "vencido", futura: "nada que hacer" };

/**
 * Una copropiedad como fachada: cada piso es un tipo de documento u obligación y cada ventana, un mes. Se lee de un vistazo qué está
 * hecho (encendido) y qué falta. Lleva una descripción en texto para quien no la ve.
 */
export function Fachada({ pisos, columnas, resumen, className }: {
  pisos: { etiqueta: string; ventanas: Ventana[] }[];
  /** Rótulos bajo cada columna («E», «F»…). */
  columnas?: string[];
  /** Lo que dice la fachada, en una frase. */
  resumen: string;
  className?: string;
}) {
  const n = Math.max(1, ...pisos.map((p) => p.ventanas.length));
  return (
    <div className={unir("k-fach", className)} role="img" aria-label={resumen} style={{ ["--n" as string]: n }}>
      {pisos.map((p) => (
        <div key={p.etiqueta} className="k-fach-piso">
          <span className="k-fach-et">{p.etiqueta}</span>
          <span className="k-fach-fila">
            {p.ventanas.map((v, i) => (
              <i key={i} data-luz={v.luz} title={`${v.titulo}: ${PALABRA[v.luz]}`} />
            ))}
          </span>
        </div>
      ))}
      {columnas && (
        <div className="k-fach-piso k-fach-pie" aria-hidden="true">
          <span className="k-fach-et" />
          <span className="k-fach-fila">{columnas.map((c, i) => <small key={i}>{c}</small>)}</span>
        </div>
      )}
    </div>
  );
}
