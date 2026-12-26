import "server-only";
import { getStore } from "@netlify/blobs";
import { after } from "next/server";
import type { Season } from "./data";

/**
 * Lectures communes à tous les joueurs (Stats, Hall of Fame), gardées une minute : la base n'est pas relue pour chaque visiteur.
 * Rien ne tourne tout seul, c'est une visite qui déclenche la lecture.
 * Deux niveaux : la mémoire du serveur, puis le stockage du site (Netlify Blobs), commun à tous les serveurs.
 * Stockage muet ou en panne : on lit la base directement, comme avant.
 */
export const DUREE = 60_000;
const DELAI_LECTURE = 600;
const DELAI_ECRITURE = 5_000;
/** Après une panne du stockage, on ne lui redemande rien pendant ce temps. */
const PAUSE = 5 * 60_000;
/** Au serveur et à la base de s'accorder sur l'heure : avant, un joueur pourrait encore ne lire que sa propre liste. */
const MARGE_REVELATION = 30_000;

/** À changer si la forme des données gardées change. */
const VERSION = "v1";

interface Garde {
  cle: string;
  lu: number;
  valeur: unknown;
}
export interface Lecture<T> {
  valeur: T;
  /** Faux si une lecture a échoué : le résultat sert une fois, sans être gardé. */
  complet: boolean;
}

const memoire = new Map<string, Garde>();
let pauseJusqua = 0;

function limite<T>(p: Promise<T>, ms: number): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  const trop = new Promise<never>((_, non) => {
    t = setTimeout(() => non(new Error(`stockage Netlify muet après ${ms} ms`)), ms);
  });
  return Promise.race([p, trop]).finally(() => clearTimeout(t));
}

async function stockage<T>(action: () => Promise<T>, ms: number): Promise<T | null> {
  if (Date.now() < pauseJusqua) return null;
  try {
    return await limite(action(), ms);
  } catch (error) {
    pauseJusqua = Date.now() + PAUSE;
    console.error("lecture partagée :", error);
    return null;
  }
}

/** Une fois les listes révélées, tous les joueurs lisent la même chose. Avant, jamais de lecture partagée. */
export function partageable(season: Pick<Season, "reveal_at">, maintenant = Date.now()) {
  return !!season.reveal_at && new Date(season.reveal_at).getTime() + MARGE_REVELATION <= maintenant;
}

/** `lire` ne doit rien renvoyer de propre au joueur connecté. Renvoie aussi l'heure de la lecture. */
export async function lecturePartagee<T>(nom: string, season: Season, lire: () => Promise<Lecture<T>>): Promise<{ valeur: T; lu: number }> {
  if (!partageable(season)) return { valeur: (await lire()).valeur, lu: Date.now() };
  const place = `${nom}-${season.id}`;
  // Date de révélation ou barème changés : on relit
  const cle = [VERSION, season.reveal_at, season.rule_set_id].join("|");
  const bon = (g: Garde | null | undefined): g is Garde => !!g && g.cle === cle && Date.now() - g.lu < DUREE;

  const ici = memoire.get(place);
  if (bon(ici)) return { valeur: ici.valeur as T, lu: ici.lu };
  const commun = await stockage(async () => (await getStore("lectures-partagees").get(place, { type: "json" })) as Garde | null, DELAI_LECTURE);
  if (bon(commun)) {
    memoire.set(place, commun);
    return { valeur: commun.valeur as T, lu: commun.lu };
  }

  const lu = Date.now();
  const { valeur, complet } = await lire();
  if (complet) {
    const garde: Garde = { cle, lu, valeur };
    memoire.set(place, garde);
    // Une fois la page envoyée : le joueur n'attend pas l'écriture
    after(() => stockage(() => getStore("lectures-partagees").setJSON(place, garde), DELAI_ECRITURE));
  }
  return { valeur, lu };
}
