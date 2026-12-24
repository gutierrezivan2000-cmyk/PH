/**
 * El símbolo de SOPH.IA: un edificio de cinco pisos cuyas ventanas encendidas dibujan una «S».
 * Es la idea de toda la interfaz («Fachada»): una copropiedad es un edificio, y lo que ya está hecho se ve encendido.
 */
const PISOS = ["111", "100", "111", "001", "111"];

export function MarcaS({ tam = 38, titulo }: { tam?: number; titulo?: string }) {
  return (
    <svg className="marca-s" width={tam} height={tam} viewBox="0 0 40 40" role={titulo ? "img" : undefined} aria-label={titulo} aria-hidden={titulo ? undefined : true} focusable="false">
      <rect className="marca-s-muro" x="5" y="1.5" width="30" height="37" rx="5" />
      {PISOS.flatMap((piso, f) =>
        piso.split("").map((v, c) => (
          <rect key={`${f}${c}`} className={v === "1" ? "marca-s-luz" : "marca-s-off"} x={10.2 + c * 7.1} y={5.6 + f * 6.1} width="5.4" height="4.4" rx="1.1" />
        )),
      )}
    </svg>
  );
}
