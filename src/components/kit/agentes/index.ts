import type { StaticImageData } from "next/image";
import type { AgenteId } from "../Sigilo";
import themis from "./themis.webp";
import themisCara from "./themis-cara.webp";
import chronos from "./chronos.webp";
import chronosCara from "./chronos-cara.webp";
import metra from "./metra.webp";
import metraCara from "./metra-cara.webp";
import nomethes from "./nomethes.webp";
import nomethesCara from "./nomethes-cara.webp";
import hermes from "./hermes.webp";
import hermesCara from "./hermes-cara.webp";
import logistes from "./logistes.webp";
import logistesCara from "./logistes-cara.webp";

/** Los retratos de los agentes (hechos con Sume, diciembre de 2026). `cara` es un recorte cerrado: a 34 px se reconoce; el entero, no. */
export const RETRATOS: Record<AgenteId, { entero: StaticImageData; cara: StaticImageData }> = {
  themis: { entero: themis, cara: themisCara },
  chronos: { entero: chronos, cara: chronosCara },
  metra: { entero: metra, cara: metraCara },
  nomethes: { entero: nomethes, cara: nomethesCara },
  hermes: { entero: hermes, cara: hermesCara },
  logistes: { entero: logistes, cara: logistesCara },
};
