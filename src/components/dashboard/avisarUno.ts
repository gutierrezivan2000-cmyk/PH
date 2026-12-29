import { avisar, quitarAviso } from "@/components/kit";

let errorAnterior: number | null = null;

/**
 * Como `avisar`, para el resultado de una acción que se repite hasta que sale: el error del intento anterior se quita al llegar el
 * resultado nuevo. Un error no se va solo, y quedaba «No se guardó» en pantalla al lado de «Guardado».
 */
export function avisarUno(aviso: Parameters<typeof avisar>[0]): number {
  if (errorAnterior !== null) quitarAviso(errorAnterior);
  const id = avisar(aviso);
  errorAnterior = aviso.tipo === "error" ? id : null;
  return id;
}
