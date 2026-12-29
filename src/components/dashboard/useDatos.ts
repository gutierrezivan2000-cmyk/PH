"use client";

import { useCallback, useEffect, useState } from "react";
import { pedirDatos, type Fallo } from "./carga";

/**
 * Los datos de una ruta GET para una pantalla, con su carga y su fallo.
 *
 * Lo que devuelve es SIEMPRE de la `url` actual: al pasar de una copropiedad a otra, lo de la anterior deja de mostrarse en el acto y una
 * respuesta que llega tarde se descarta. Antes la lista del edificio A seguía en pantalla bajo la pestaña del B (para siempre, si esa
 * carga fallaba) y se podía actuar sobre ella. Con `url` null no pide nada.
 */
export function useDatos<T>(url: string | null) {
  const [estado, setEstado] = useState<{ url: string; datos?: T; fallo?: Fallo } | null>(null);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    let vigente = true;
    pedirDatos<T>(url).then((r) => {
      if (!vigente) return;
      // Si falla una actualización, lo que ya estaba en pantalla se queda, con el aviso.
      setEstado((previo) => (r.ok ? { url, datos: r.datos } : { url, datos: previo?.url === url ? previo.datos : undefined, fallo: r.fallo }));
    });
    return () => {
      vigente = false;
    };
  }, [url, version]);

  /** Vuelve a pedirlos sin quitar lo que se ve (después de un cambio). */
  const recargar = useCallback(() => setVersion((v) => v + 1), []);
  /** Empieza de cero, con el esqueleto (después de un fallo). */
  const reintentar = useCallback(() => {
    setEstado(null);
    setVersion((v) => v + 1);
  }, []);

  const actual = estado?.url === url ? estado : null;
  return { datos: actual?.datos, fallo: actual?.fallo ?? null, cargando: url !== null && !actual, recargar, reintentar };
}
