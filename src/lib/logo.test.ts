import { describe, expect, it } from "vitest";
import { direccionDelLogo, esBlobPrivado, tipoDeImagen } from "./logo";

describe("logo", () => {
  it("solo los archivos de un almacén privado pasan por nuestra ruta", () => {
    expect(esBlobPrivado("https://abc.private.blob.vercel-storage.com/subidas/u1/branding/l.png")).toBe(true);
    expect(esBlobPrivado("https://abc.public.blob.vercel-storage.com/subidas/u1/branding/l.png")).toBe(false);
    expect(esBlobPrivado("https://x.private.blob.vercel-storage.com.malo.example/l.png")).toBe(false);
    expect(esBlobPrivado("no es una url")).toBe(false);
  });

  it("la dirección es absoluta y cambia con cada logo", () => {
    const a = direccionDelLogo("u1", "https://x/1.png", "https://app.co");
    expect(a).toMatch(/^https:\/\/app\.co\/api\/marca\/logo\/u1\?v=[0-9a-f]{10}$/);
    expect(direccionDelLogo("u1", "https://x/2.png", "https://app.co")).not.toBe(a);
    expect(direccionDelLogo("u1", "https://x/1.png", "https://app.co")).toBe(a);
  });

  it("el tipo sale de los bytes: un HTML o un SVG disfrazados no son una imagen", () => {
    const de = (t: string) => new TextEncoder().encode(t);
    expect(tipoDeImagen(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(tipoDeImagen(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(tipoDeImagen(de("RIFF1234WEBPVP8 "))).toBe("image/webp");
    for (const t of ["<html><script>", "<svg xmlns=", "%PDF-1.7", "RIFF1234WAVE", ""]) expect(tipoDeImagen(de(t)), t).toBeNull();
  });
});
