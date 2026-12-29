"use client";

import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Aviso, Boton, ErrorCarga, Vacio } from "@/components/kit";
import { accionDe, type Fallo } from "./carga";

/**
 * Lo que se pinta donde iría la lista cuando no se pudo cargar: por el plan, un candado y «Ver planes»; por cualquier otra cosa, el
 * error y «Reintentar». `sobreElPlan` cuenta para qué sirve la función a quien todavía no la tiene. `enLinea`: solo un aviso, porque lo que
 * se tenía sigue en pantalla o el resto de la página sirve igual.
 */
export function FalloDeCarga({ fallo, titulo, alReintentar, sobreElPlan, enLinea, nivel = 2 }: {
  fallo: Fallo;
  /** «No pudimos cargar las solicitudes.» */
  titulo: string;
  alReintentar: () => void;
  sobreElPlan?: ReactNode;
  enLinea?: boolean;
  nivel?: 2 | 3;
}) {
  const accion = accionDe(fallo);
  if (enLinea) {
    return (
      <div style={{ marginBottom: 20 }}>
        <Aviso enLinea tipo="error" titulo={titulo} texto={fallo.texto} accion={accion ?? { etiqueta: "Reintentar", alElegir: alReintentar }} />
      </div>
    );
  }
  if (fallo.salida === "planes") {
    return <Vacio nivel={nivel} icono={Lock} tono="violet" titulo={fallo.texto} texto={sobreElPlan} acciones={<Boton href={accion?.href}>{accion?.etiqueta}</Boton>} />;
  }
  return (
    <ErrorCarga
      nivel={nivel}
      titulo={titulo}
      texto={fallo.texto}
      acciones={accion ? <Boton href={accion.href}>{accion.etiqueta}</Boton> : <Boton variante="secundario" onClick={alReintentar}>Reintentar</Boton>}
    />
  );
}
