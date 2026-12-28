"use client";

import { useEffect, type RefObject } from "react";
import { mapaDeLente } from "@/lib/lente";

/** Solo Chromium pinta filtros SVG dentro de backdrop-filter; los demás navegadores se quedan con el desenfoque del CSS (`.v-flota`). */
function puedeRefractar(): boolean {
  const marcas = (navigator as Navigator & { userAgentData?: { brands?: { brand: string }[] } }).userAgentData?.brands;
  return Boolean(marcas?.some((m) => m.brand === "Chromium")) && !window.matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)").matches;
}

let contador = 0;

/**
 * Convierte una pieza flotante en una lente: lo que pasa por debajo se dobla en sus bordes. Mejora progresiva: si no se puede, queda el
 * vidrio desenfocado de siempre. Se recalcula cuando la pieza cambia de tamaño (el cuadro de escribir crece con el texto).
 */
export function useLente(ref: RefObject<HTMLElement | null>, { bisel = 20, fuerza = 46, desenfoque = 5 }: { bisel?: number; fuerza?: number; desenfoque?: number } = {}) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !puedeRefractar()) return;
    const id = `lente-${++contador}`;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("style", "position:absolute;width:0;height:0;overflow:hidden");
    document.body.append(svg);
    const lienzo = document.createElement("canvas");
    let cuadro = 0;
    let medida = "";
    const pintar = () => {
      cuadro = 0;
      const w = Math.round(el.offsetWidth);
      const h = Math.round(el.offsetHeight);
      if (w < 8 || h < 8 || medida === `${w}x${h}`) return;
      medida = `${w}x${h}`;
      lienzo.width = w;
      lienzo.height = h;
      const ctx = lienzo.getContext("2d");
      if (!ctx) return;
      ctx.putImageData(new ImageData(mapaDeLente(w, h, parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, Math.min(bisel, h / 2)), w, h), 0, 0);
      svg.innerHTML = `<filter id="${id}" x="0" y="0" width="${w}" height="${h}" filterUnits="userSpaceOnUse" primitiveUnits="userSpaceOnUse" color-interpolation-filters="sRGB"><feImage href="${lienzo.toDataURL()}" x="0" y="0" width="${w}" height="${h}" result="mapa"/><feGaussianBlur in="SourceGraphic" stdDeviation="${desenfoque}" result="suave"/><feDisplacementMap in="suave" in2="mapa" scale="${fuerza}" xChannelSelector="R" yChannelSelector="G"/></filter>`;
      el.style.setProperty("backdrop-filter", `url(#${id}) saturate(1.7)`);
    };
    pintar();
    const ro = new ResizeObserver(() => { cuadro ||= requestAnimationFrame(pintar); });
    ro.observe(el);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(cuadro);
      svg.remove();
      el.style.removeProperty("backdrop-filter");
    };
  }, [ref, bisel, fuerza, desenfoque]);
}

const CON_LUZ = ".v-luz, .k-acceso, .k-kpi, .k-agente, .k-cubo, .k-plan, .asis-ag, .ini-prop, .k-btn, .pedir, .ch-caja";

/** Una sola escucha para toda la app: el brillo del vidrio sigue al cursor sobre la pieza que tiene debajo. Solo con ratón y con movimiento. */
export function LuzDelCursor() {
  useEffect(() => {
    if (!window.matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
    let cuadro = 0;
    let ultimo: PointerEvent | null = null;
    const mover = () => {
      cuadro = 0;
      const e = ultimo;
      const pieza = e && (e.target as Element | null)?.closest?.<HTMLElement>(CON_LUZ);
      if (!e || !pieza) return;
      const r = pieza.getBoundingClientRect();
      pieza.style.setProperty("--lx", `${Math.round(e.clientX - r.left)}px`);
      pieza.style.setProperty("--ly", `${Math.round(e.clientY - r.top)}px`);
    };
    const alMover = (e: PointerEvent) => { ultimo = e; cuadro ||= requestAnimationFrame(mover); };
    document.addEventListener("pointermove", alMover, { passive: true });
    return () => {
      document.removeEventListener("pointermove", alMover);
      cancelAnimationFrame(cuadro);
    };
  }, []);
  return null;
}
