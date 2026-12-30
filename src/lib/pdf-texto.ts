/**
 * Texto que se puede imprimir con las fuentes estándar de un PDF (Helvetica), que solo conocen el alfabeto latino (WinAnsi).
 *
 * Lo que no está ahí no da error: sale CAMBIADO. «una mayoría ≥ 70 %» se imprimía «una mayoría e 70 %», y los emojis, como letras
 * sueltas. Aquí cada símbolo se escribe con uno equivalente que sí existe, y lo que no tiene equivalente se quita. Pura.
 */
const EQUIVALENTES: Record<string, string> = {
  "≥": ">=", "≤": "<=", "≠": "!=", "≈": "~", "−": "-", "→": "->", "←": "<-", "↔": "<->", "⇒": "=>", "∞": "infinito", "√": "raíz de ", "∑": "suma",
  "✓": "Sí", "✔": "Sí", "✅": "Sí", "☑": "[x]", "✗": "No", "✘": "No", "❌": "No", "☐": "[ ]", "☒": "[x]", "⚠": "Atención:",
  "●": "•", "○": "•", "■": "•", "□": "•", "▪": "•", "▫": "•", "◆": "•", "►": "•", "▶": "•", "★": "*", "☆": "*",
  "‐": "-", "‑": "-", "‒": "–", "―": "—", "─": "-", "│": "|", "′": "'", "″": '"',
};

/** Los únicos caracteres por encima de U+00FF que tiene WinAnsi. */
const DE_WINANSI = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
const seImprime = (c: string): boolean => {
  const n = c.codePointAt(0)!;
  return n === 9 || n === 10 || (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || DE_WINANSI.has(c);
};

export function textoParaPdf(texto: string): string {
  // NFC: una «é» escrita como «e» más un acento suelto (así copia macOS) es una letra que sí existe; por separado, el acento se perdía.
  const limpio = texto.replace(/\r\n?/g, "\n").normalize("NFC").replace(/[\u2000-\u200a\u202f\u205f\u3000]/g, " ");
  let salida = "";
  let quitado = false;
  for (const c of limpio) {
    const listo = seImprime(c) ? c : EQUIVALENTES[c];
    if (listo === undefined) {
      quitado = true;
      continue;
    }
    // Un emoji quitado deja dos espacios seguidos, o uno al comienzo del renglón.
    if (quitado && listo === " " && (salida === "" || /[ \n]$/.test(salida))) continue;
    quitado = false;
    salida += listo;
  }
  return salida;
}
