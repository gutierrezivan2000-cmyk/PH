/**
 * ¿Se pudo leer el archivo? Una sola respuesta para todos los que usan los lectores (generar, corregir, reglamento).
 *
 * Los lectores no lanzan cuando fallan: devuelven un marcador entre corchetes («[PDF: x.pdf — no se pudo extraer el texto]») o el
 * encabezado sin nada debajo (un PDF escaneado, una hoja vacía). Cada pantalla reconocía solo algunos de esos marcadores, así que
 * el archivo se perdía en silencio: el informe salía sin él y decía «Archivos usados: 3», y un reglamento en .doc quedaba guardado
 * como si su texto fuera «[Archivo no soportado…]».
 *
 * Puro: sin base de datos ni SDK.
 */

/* Un nombre de archivo puede llevar corchetes («acta [final].pdf»): se mira la primera línea, no hasta el primer «]». */
const MARCADOR_DE_FALLO =
  /^\[(?:Archivo no soportado|.*—\s*(?:error al analizar|error al procesar|no se pudo|an[aá]lisis visual no disponible|formato no soportado))/i;

/** El lector devolvió un marcador de error en vez del contenido. */
export const esMarcadorDeFallo = (texto: string): boolean => MARCADOR_DE_FALLO.test(texto.trim());

/** Lo que hay de verdad en el texto de un lector: sin su encabezado ni los nombres de las hojas. */
export function contenidoLeido(texto: string): string {
  return texto
    .trim()
    .replace(/^\[(?:Contenido de|Datos de hoja|Transcripción de|Análisis de|Archivo de texto|Archivo:|Archivo adicional).*\]\s*/i, "")
    .replace(/^--- Hoja: .* ---$/gm, "")
    .trim();
}

/** Falló, o no trae ni una letra ni un número (un PDF escaneado, un documento en blanco). */
export const sinContenidoLegible = (texto: string): boolean => esMarcadorDeFallo(texto) || !/[\p{L}\p{N}]/u.test(contenidoLeido(texto));

/** Word de antes de 2007: ninguno de nuestros lectores lo abre. Se dice al elegirlo, no después de subirlo. */
export const esWordAntiguo = (nombre: string): boolean => /\.doc$/i.test(nombre.trim());

export const mensajeDeWordAntiguo = (nombre: string): string =>
  `«${nombre}» es un Word antiguo (.doc) que no podemos leer. Guárdalo como .docx o PDF y vuelve a subirlo.`;

/** Por qué no se pudo leer, en palabras para la persona. */
export function motivoDeNoLectura(nombre: string, texto: string): string {
  if (esWordAntiguo(nombre)) return "es un Word antiguo: guárdalo como .docx o PDF";
  if (/^\[Archivo no soportado|formato no soportado/i.test(texto.trim())) return "no reconocemos ese formato";
  if (!esMarcadorDeFallo(texto)) return /\.pdf$/i.test(nombre) ? "no tiene texto: parece escaneado" : "no tiene contenido que podamos leer";
  return "no pudimos abrirlo: revisa que no esté dañado o protegido con clave";
}

export type ArchivoNoLeido = { nombre: string; motivo: string };

/** La lista guardada en `outputFiles.archivosNoLeidos` (texto JSON), leída con tolerancia. */
export function leerArchivosNoLeidos(crudo: unknown): ArchivoNoLeido[] {
  if (typeof crudo !== "string" || !crudo) return [];
  try {
    const lista: unknown = JSON.parse(crudo);
    if (!Array.isArray(lista)) return [];
    return lista.flatMap((x): ArchivoNoLeido[] =>
      x && typeof x === "object" && typeof (x as ArchivoNoLeido).nombre === "string"
        ? [{ nombre: (x as ArchivoNoLeido).nombre, motivo: String((x as ArchivoNoLeido).motivo ?? "") }]
        : [],
    );
  } catch {
    return [];
  }
}
