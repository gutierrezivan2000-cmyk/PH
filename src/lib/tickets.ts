/**
 * ¿El ticket tiene una respuesta del equipo que la persona no ha leído? Puro: lo usan el listado y el conteo del menú.
 *
 * Los tickets de antes de guardar `userSeenAt` solo cuentan si siguen esperando a la persona («pending»): si no, al estrenar esto
 * aparecerían como nuevas todas las respuestas viejas.
 */
export function tieneRespuestaNueva(t: { status: string; userSeenAt: Date | null; ultimaDelEquipo: Date | null }): boolean {
  if (!t.ultimaDelEquipo) return false;
  if (!t.userSeenAt) return t.status === "pending";
  return t.ultimaDelEquipo.getTime() > t.userSeenAt.getTime();
}
