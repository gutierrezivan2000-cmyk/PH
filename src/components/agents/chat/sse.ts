/** Un evento del servidor (`event:` + `data:` en JSON). */
export type Evento = { tipo: string; datos: Record<string, unknown> };

/**
 * Lee un flujo de eventos aunque la red lo parta por cualquier sitio (a mitad de una letra con tilde, entre `event` y `data`…). Un bloque
 * que no se entiende se salta: es preferible perder un aviso a perder la respuesta.
 */
export async function* leerEventos(cuerpo: ReadableStream<Uint8Array>): AsyncGenerator<Evento> {
  const lector = cuerpo.getReader();
  const deco = new TextDecoder();
  let resto = "";
  try {
    for (;;) {
      const { done, value } = await lector.read();
      resto += done ? deco.decode() : deco.decode(value, { stream: true });
      const bloques = resto.split("\n\n");
      resto = done ? "" : (bloques.pop() ?? "");
      for (const bloque of bloques) {
        let tipo = "message";
        let datos = "";
        for (const linea of bloque.split("\n")) {
          if (linea.startsWith("event: ")) tipo = linea.slice(7).trim();
          else if (linea.startsWith("data: ")) datos += linea.slice(6);
        }
        if (!datos) continue;
        try {
          yield { tipo, datos: JSON.parse(datos) as Record<string, unknown> };
        } catch {
          /* bloque ilegible */
        }
      }
      if (done) return;
    }
  } finally {
    lector.releaseLock();
  }
}
