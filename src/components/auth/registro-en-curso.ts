/**
 * La contraseña que se acaba de escribir al crear la cuenta, para no pedirla otra vez al verificar el código.
 *
 * Vive SOLO en la memoria de esta pestaña (ni en la URL, ni en sessionStorage, ni en cookies): si la persona recarga o abre el código
 * en otro dispositivo, se le vuelve a pedir. Se borra en cuanto la cuenta queda verificada.
 */
let enCurso: { email: string; clave: string } | null = null;

export const recordarClave = (email: string, clave: string) => { enCurso = { email: email.trim().toLowerCase(), clave }; };
export const claveRecordada = (email: string) => (enCurso && enCurso.email === email.trim().toLowerCase() ? enCurso.clave : "");
export const olvidarClave = () => { enCurso = null; };
