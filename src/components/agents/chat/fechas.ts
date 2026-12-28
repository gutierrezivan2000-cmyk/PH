const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const dia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
const hora = (d: Date) => d.toLocaleTimeString("es-CO", { hour: "numeric", minute: "2-digit" });

/** Grupo de una conversación en la lista, por día de calendario (no por ventanas de 24 horas): Hoy, Ayer, Últimos 7 días, o el mes. */
export function grupoDe(iso: string, ahora = new Date()): string {
  const d = new Date(iso);
  const dias = Math.round((dia(ahora) - dia(d)) / 86_400_000);
  if (dias <= 0) return "Hoy";
  if (dias === 1) return "Ayer";
  if (dias < 7) return "Últimos 7 días";
  const mes = MESES[d.getMonth()];
  const conAnio = d.getFullYear() === ahora.getFullYear() ? mes : `${mes} de ${d.getFullYear()}`;
  return conAnio[0].toUpperCase() + conAnio.slice(1);
}

/** Cuándo se dijo algo: la hora si fue hoy; si no, también el día. */
export function cuando(iso: string, ahora = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  if (dia(d) === dia(ahora)) return hora(d);
  return `${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}${d.getFullYear() === ahora.getFullYear() ? "" : ` ${d.getFullYear()}`}, ${hora(d)}`;
}

/** Junta en grupos consecutivos conversaciones que ya vienen de la más reciente a la más vieja. */
export function porGrupos<T extends { updatedAt: string }>(chats: T[], ahora = new Date()): { grupo: string; chats: T[] }[] {
  const r: { grupo: string; chats: T[] }[] = [];
  for (const c of chats) {
    const g = grupoDe(c.updatedAt, ahora);
    if (r.at(-1)?.grupo === g) r.at(-1)!.chats.push(c);
    else r.push({ grupo: g, chats: [c] });
  }
  return r;
}
