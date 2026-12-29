"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { MODULOS_PAUSADOS, moduloVisible, type ComingSoonKey } from "@/lib/feature-flags";

type Mapa = { modulos: Partial<Record<ComingSoonKey, boolean>>; planSuperior: ComingSoonKey[] };
let pedido: Promise<Mapa | null> | null = null;

/**
 * Una sola petición para toda la sesión. Si falla devuelve null y se olvida, para que la próxima pantalla lo vuelva a intentar: antes el
 * fallo se guardaba como «ningún módulo» y a quien ya pagaba Cartera se le mostraba «Próximamente» hasta recargar la página.
 */
export function cargarModulos(): Promise<Mapa | null> {
  pedido ??= fetch("/api/modulos")
    .then((r) => (r.ok ? r.json() : null))
    .then((d): Mapa | null => (d?.modulos ? { modulos: d.modulos, planSuperior: Array.isArray(d.planSuperior) ? d.planSuperior : [] } : null))
    .catch(() => null)
    .then((m) => {
      if (!m) pedido = null;
      return m;
    });
  return pedido;
}

/** Con respuesta manda el servidor; sin ella (cargando o sin conexión), lo que permite la bandera del módulo. */
export function esVisible(servidor: Mapa | null, clave: ComingSoonKey, role?: string | null): boolean {
  return servidor ? Boolean(servidor.modulos[clave]) : moduloVisible(clave, { role });
}

/**
 * Qué módulos en lanzamiento gradual ve esta sesión. Mientras el servidor responde se usa el rol (los admins ven todo al
 * instante); después manda el servidor, que además conoce la lista `PILOTO_EMAILS`.
 */
export function useModulos(): {
  visible: (clave: ComingSoonKey) => boolean;
  /** Lanzado, pero su plan no lo cubre: el menú lo marca «Business» y la pantalla explica cómo activarlo. */
  exigePlan: (clave: ComingSoonKey) => boolean;
  listo: boolean;
} {
  const { data: session } = useSession();
  const [servidor, setServidor] = useState<Mapa | null>(null);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    let activo = true;
    cargarModulos().then((m) => {
      if (!activo) return;
      setServidor(m);
      setListo(true);
    });
    return () => {
      activo = false;
    };
  }, []);
  const role = session?.user?.role;
  return {
    listo,
    visible: (clave) => esVisible(servidor, clave, role),
    exigePlan: (clave) => Boolean(servidor?.planSuperior.includes(clave)),
  };
}

export { MODULOS_PAUSADOS };
