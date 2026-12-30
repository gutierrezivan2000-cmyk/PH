"use client";

import { useCallback, useMemo, useState } from "react";
import { propiedadInicial, recordarPropiedad } from "./propiedadElegida";
import { useDatos } from "./useDatos";

export type Copropiedad = { id: string; name: string };

/** Las copropiedades de la cuenta y la elegida, que se conserva al pasar de una pantalla a otra (ver `propiedadElegida`). */
export function useCopropiedades() {
  const { datos, cargando, fallo, reintentar } = useDatos<Copropiedad[]>("/api/properties");
  const [elegida, setElegida] = useState<string | null>(null);
  const propiedades = useMemo(() => (Array.isArray(datos) ? datos.map(({ id, name }) => ({ id, name })) : []), [datos]);
  // La lista solo llega en el navegador, así que aquí ya se puede leer la dirección y lo recordado.
  const inicial = useMemo(() => propiedadInicial(propiedades), [propiedades]);

  const elegir = useCallback((id: string) => {
    setElegida(id);
    recordarPropiedad(id);
  }, []);

  return { propiedades, cargando, fallo: datos ? null : fallo, propiedadId: elegida ?? inicial, elegir, reintentar };
}
