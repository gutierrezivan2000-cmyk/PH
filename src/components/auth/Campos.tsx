"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type ComponentProps, type ReactNode } from "react";

/** Campo con su etiqueta visible (un placeholder no reemplaza una etiqueta: desaparece al escribir). */
export function CampoDeAcceso({ etiqueta, ...props }: { etiqueta: string } & Omit<ComponentProps<"input">, "id">) {
  const id = useId();
  return (
    <div className="ac-campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div><input id={id} {...props} /></div>
    </div>
  );
}

export function CampoDeClave({ etiqueta, ...props }: { etiqueta: string } & Omit<ComponentProps<"input">, "id" | "type">) {
  const id = useId();
  const [ver, setVer] = useState(false);
  return (
    <div className="ac-campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div>
        <input id={id} type={ver ? "text" : "password"} {...props} style={{ paddingRight: 50 }} />
        <button type="button" className="ac-ojo" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar la contraseña" : "Mostrar la contraseña"} aria-pressed={ver}>
          {ver ? <EyeOff aria-hidden="true" focusable="false" /> : <Eye aria-hidden="true" focusable="false" />}
        </button>
      </div>
    </div>
  );
}

export function AvisoDeAcceso({ tipo = "error", children }: { tipo?: "error" | "nota" | "bien"; children: ReactNode }) {
  return <p className="ac-aviso" data-t={tipo} role={tipo === "error" ? "alert" : "status"}>{children}</p>;
}
