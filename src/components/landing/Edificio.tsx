"use client";

import Image from "next/image";
import { useState } from "react";
import { VENTANAS } from "./datos";
import fachada from "./img/fachada.webp";

/** El edificio: cada ventana encendida es una función. Se puede recorrer por la foto o por la lista (la lista es la que leen los lectores). */
export function Edificio() {
  const [actual, setActual] = useState(VENTANAS[0].id);
  const v = VENTANAS.find((x) => x.id === actual) ?? VENTANAS[0];
  return (
    <div className="lp-edif">
      <div className="lp-foto">
        <Image src={fachada} alt="" fill sizes="(max-width: 1000px) 100vw, 760px" placeholder="blur" />
        {VENTANAS.map((x) => (
          <button key={x.id} type="button" tabIndex={-1} aria-hidden="true" title={x.nombre} data-viva={x.id === actual || undefined}
            style={{ left: `${x.caja[0]}%`, top: `${x.caja[1]}%`, width: `${x.caja[2]}%`, height: `${x.caja[3]}%` }}
            onClick={() => setActual(x.id)} onPointerEnter={(e) => { if (e.pointerType === "mouse") setActual(x.id); }} />
        ))}
      </div>
      <div className="lp-edif-t">
        <ul className="lp-lista" aria-label="Lo que hace SOPH.IA">
          {VENTANAS.map((x) => (
            <li key={x.id}><button type="button" aria-pressed={x.id === actual} aria-controls="lp-ventana" onClick={() => setActual(x.id)}>{x.nombre}</button></li>
          ))}
        </ul>
        <div id="lp-ventana" className="lp-ventana" aria-live="polite">
          <h3>{v.titulo}</h3>
          <p>{v.texto}</p>
          <p className="lp-plan">{v.plan}</p>
        </div>
      </div>
    </div>
  );
}
