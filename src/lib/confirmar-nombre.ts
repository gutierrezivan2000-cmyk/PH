/** Para confirmar un borrado escribiendo el nombre: importa que sea ESE nombre, no las tildes, las mayúsculas ni un espacio de más. */
const llano = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

export const mismoNombre = (escrito: string, nombre: string): boolean => llano(escrito) !== "" && llano(escrito) === llano(nombre);
