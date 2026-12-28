/**
 * La geometría de un vidrio líquido: cuánto se desvía la luz en cada punto de una pieza de esquinas redondeadas.
 *
 * El borde de la pieza es un bisel convexo (una «gota»): cerca del filo la superficie está muy inclinada y la luz se dobla hacia adentro;
 * en el centro es plana y no pasa nada. La inclinación sale de la curva del bisel y el desvío, de la ley de Snell con el índice del vidrio.
 * El resultado se guarda como imagen (rojo = horizontal, verde = vertical, 128 = quieto), que es lo que lee feDisplacementMap.
 */
const INDICE_DEL_VIDRIO = 1.5;

/** Desvío relativo (0 a 1) a una distancia `t` del filo: 0 = en el filo, 1 = donde termina el bisel. */
export function desvioEnElBisel(t: number): number {
  if (t >= 1 || t < 0) return 0;
  const u = 1 - Math.max(t, 0.004);
  const altura = Math.pow(1 - u ** 4, 0.25);
  const pendiente = u ** 3 / Math.pow(1 - u ** 4, 0.75);
  const entrada = Math.atan(pendiente);
  const salida = Math.asin(Math.sin(entrada) / INDICE_DEL_VIDRIO);
  return Math.min(1, ((0.35 + altura) * Math.tan(entrada - salida)) / 0.62);
}

/** Desvío en un punto: vector hacia el interior de la pieza, con componentes entre -1 y 1. */
export function desvio(x: number, y: number, ancho: number, alto: number, radio: number, bisel: number): [number, number] {
  const r = Math.min(radio, ancho / 2, alto / 2);
  const cx = Math.min(Math.max(x, r), ancho - r);
  const cy = Math.min(Math.max(y, r), alto - r);
  let nx = x - cx;
  let ny = y - cy;
  const lejos = Math.hypot(nx, ny);
  // Fuera de las esquinas, el filo más cercano es un lado recto.
  let distancia = r - lejos;
  if (lejos === 0) {
    const lados = [x, ancho - x, y, alto - y];
    distancia = Math.min(...lados);
    const cual = lados.indexOf(distancia);
    [nx, ny] = ([[-1, 0], [1, 0], [0, -1], [0, 1]] as const)[cual];
  } else {
    nx /= lejos;
    ny /= lejos;
  }
  if (distancia < 0) return [0, 0];
  const m = desvioEnElBisel(distancia / bisel);
  return m === 0 ? [0, 0] : [-nx * m, -ny * m];
}

/** El mapa completo en RGBA, listo para un ImageData. */
export function mapaDeLente(ancho: number, alto: number, radio: number, bisel: number): Uint8ClampedArray<ArrayBuffer> {
  const px = new Uint8ClampedArray(ancho * alto * 4);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const [dx, dy] = desvio(x + 0.5, y + 0.5, ancho, alto, radio, bisel);
      const i = (y * ancho + x) * 4;
      px[i] = Math.round(128 + dx * 127);
      px[i + 1] = Math.round(128 + dy * 127);
      px[i + 2] = 128;
      px[i + 3] = 255;
    }
  }
  return px;
}
