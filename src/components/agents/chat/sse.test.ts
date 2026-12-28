import { describe, expect, it } from "vitest";
import { leerEventos, type Evento } from "./sse";

const flujo = (bytes: Uint8Array, corte: number) =>
  new ReadableStream<Uint8Array>({ start(c) { for (let i = 0; i < bytes.length; i += corte) c.enqueue(bytes.slice(i, i + corte)); c.close(); } });
const leer = async (texto: string, corte = 1) => { const r: Evento[] = []; for await (const e of leerEventos(flujo(new TextEncoder().encode(texto), corte))) r.push(e); return r; };

describe("leerEventos", () => {
  const TEXTO = `event: meta\ndata: {"chatId":"c1"}\n\nevent: delta\ndata: {"text":"¿Qué mayoría?\\n\\nAsí."}\n\nevent: done\ndata: {}\n\n`;
  it("da lo mismo por dónde se parta la red, incluso a mitad de una tilde", async () => {
    const esperado = [{ tipo: "meta", datos: { chatId: "c1" } }, { tipo: "delta", datos: { text: "¿Qué mayoría?\n\nAsí." } }, { tipo: "done", datos: {} }];
    for (const corte of [1, 2, 3, 7, 50, 5000]) expect(await leer(TEXTO, corte)).toEqual(esperado);
  });
  it("lee el último evento aunque falte el cierre y salta los ilegibles", async () => {
    expect(await leer(`event: delta\ndata: {roto\n\n: latido\n\nevent: delta\ndata: {"text":"fin"}`)).toEqual([{ tipo: "delta", datos: { text: "fin" } }]);
  });
});
