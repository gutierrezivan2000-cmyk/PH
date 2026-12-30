/**
 * El camino de vuelta al portal después de pagar. ePayco lleva al residente a /pago/respuesta en la misma pestaña, y esa página no sabe
 * de quién es: el enlace del portal es la credencial de la unidad, así que no se le manda a ePayco en la dirección de retorno. Se
 * recuerda solo en esta pestaña.
 */
const CLAVE = "sophia-portal";
const TOKEN = /^[A-Za-z0-9_-]{16,48}$/;

export function recordarPortal(token: string): void {
  try {
    sessionStorage.setItem(CLAVE, token);
  } catch {
    /* sin almacenamiento: la página de respuesta muestra cómo volver a mano */
  }
}

/** Ruta del portal del que salió este pago, o null (otra pestaña, otro navegador, o algo que no es un enlace de portal). */
export function portalDeRegreso(): string | null {
  try {
    const token = sessionStorage.getItem(CLAVE);
    return token && TOKEN.test(token) ? `/u/${token}` : null;
  } catch {
    return null;
  }
}
