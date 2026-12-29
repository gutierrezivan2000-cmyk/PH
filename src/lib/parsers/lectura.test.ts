import { describe, expect, it } from "vitest";
import { esMarcadorDeFallo, esWordAntiguo, leerArchivosNoLeidos, motivoDeNoLectura, sinContenidoLegible } from "./lectura";
import { parseFile } from "./index";

describe("lectura: qué archivos no se pudieron leer", () => {
  it("reconoce todos los marcadores que devuelven los lectores", () => {
    for (const t of [
      "[Archivo no soportado: Reglamento 1998.doc]",
      "[Archivo no soportado: acta [final].doc]",
      "[PDF: estados.pdf — no se pudo extraer el texto]",
      "[PDF: estados [marzo].pdf — no se pudo extraer el texto]",
      "[Imagen: foto.jpg — error al analizar: 529 Overloaded]",
      "[Imagen: foto.heic — formato no soportado para analisis visual (image/heic)]",
      "[Imagen: foto.png — analisis visual no disponible (configura ANTHROPIC_API_KEY)]",
      "[Archivo: x.docx — no se pudo procesar: vacío]",
      "[Audio: junta.m4a — Error al procesar: ffmpeg. El archivo de 90MB no se pudo dividir]",
    ]) {
      expect(esMarcadorDeFallo(t), t).toBe(true);
      expect(sinContenidoLegible(t), t).toBe(true);
    }
  });

  it("un encabezado sin nada debajo (PDF escaneado, hoja vacía) tampoco se leyó", () => {
    expect(sinContenidoLegible("[Contenido de PDF: escaneado.pdf]\n\n \n\n")).toBe(true);
    expect(sinContenidoLegible("[Datos de hoja de cálculo: vacia.xlsx]\n\n--- Hoja: Hoja1 ---\n,,,\n,,,")).toBe(true);
    expect(sinContenidoLegible("[Transcripción de audio: silencio.mp3]\n")).toBe(true);
  });

  it("lo que sí trae contenido, por poco que sea, cuenta como leído", () => {
    for (const t of [
      "[Contenido de PDF: a.pdf]\nTotal recaudado: 12",
      "[Datos de hoja de cálculo: b.xlsx]\n\n--- Hoja: Hoja1 ---\nUnidad,Saldo\n101,0",
      "Se aprobó el presupuesto — no se pudo votar el segundo punto.",
      "[Análisis de imagen: c.jpg]\nUna factura.",
    ]) {
      expect(sinContenidoLegible(t), t).toBe(false);
    }
  });

  it("un .doc de verdad pasa por el lector y sale como no leído, con lo que hay que hacer", async () => {
    const r = await parseFile(new File(["binario"], "Reglamento.doc", { type: "application/msword" }));
    expect(sinContenidoLegible(r.text)).toBe(true);
    expect(motivoDeNoLectura("Reglamento.doc", r.text)).toMatch(/\.docx o PDF/);
    expect(esWordAntiguo("Reglamento.DOC")).toBe(true);
    expect(esWordAntiguo("Reglamento.docx")).toBe(false);
  });

  it("la lista guardada se lee con tolerancia", () => {
    expect(leerArchivosNoLeidos('[{"nombre":"a.doc","motivo":"x"},{"otro":1}]')).toEqual([{ nombre: "a.doc", motivo: "x" }]);
    for (const malo of [undefined, null, "", "{", "3", 7]) expect(leerArchivosNoLeidos(malo)).toEqual([]);
  });
});
