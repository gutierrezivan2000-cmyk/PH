"use client";

import { useEffect, useState } from "react";
import { pedirUso } from "@/components/dashboard/UsageCard";
import { Aviso } from "@/components/kit";
import { VER_PLANES } from "@/lib/limite-de-plan";
import { avisoDeHoras, type AvisoDeHoras } from "@/lib/meetings/horas-pantalla";

/** Las horas de reuniones que quedan, antes de grabar o subir. Si no hay tope o no se pudo consultar, no pinta nada: es información. */
export function HorasDisponibles({ className }: { className?: string }) {
  const [aviso, setAviso] = useState<AvisoDeHoras | null>(null);
  useEffect(() => {
    let vivo = true;
    void pedirUso().then((uso) => {
      if (vivo) setAviso(avisoDeHoras(uso));
    });
    return () => {
      vivo = false;
    };
  }, []);
  if (!aviso) return null;
  return (
    <Aviso
      enLinea
      rol={null}
      tipo={aviso.tipo === "info" ? "info" : "aviso"}
      titulo={aviso.texto}
      accion={aviso.tipo === "info" ? undefined : VER_PLANES}
      className={className}
    />
  );
}
