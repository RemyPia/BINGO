/**
 * Garde en mémoire, par serveur, une lecture identique pour tous les joueurs (barème, catégories).
 * `lire` ne doit rien renvoyer de propre au joueur connecté. Une lecture incomplète sert une fois, sans être gardée.
 */
export const DUREE_GARDE = 60_000;

export function gardeCourte<T>(lire: (cle: string) => Promise<{ valeur: T; complet: boolean }>) {
  const memoire = new Map<string, { lu: number; valeur: T }>();
  return async (cle: string): Promise<T> => {
    const garde = memoire.get(cle);
    if (garde && Date.now() - garde.lu < DUREE_GARDE) return garde.valeur;
    const lu = Date.now();
    const { valeur, complet } = await lire(cle);
    if (complet) memoire.set(cle, { lu, valeur });
    return valeur;
  };
}
