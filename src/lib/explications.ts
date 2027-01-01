// Explications des règles (page « Règles du jeu » et bouton « Règles » de Ma liste). Noms, points et multiplicateurs viennent
// toujours du barème ; ici, seulement ce que la description de la feuille laisse deviner.

type Params = Record<string, number>;

const TEXTS: Record<string, (p: Params) => string> = {
  // Circonstances
  evidence: (p) => `Choisi.e par ${p.min ?? 2} joueur.ses ou plus`,
  normie: (p) => `Choisi.e par ${p.min ?? 10} joueur.ses ou plus. Remplace L'évidence même (ne se cumule pas)`,
  delit_initie: () => "Tu connais ce ou cette candidat.e personnellement. Un.e seul.e par liste, décès à prouver",
  en_famille: () => "Deux candidat.es de ta liste sont de la même famille : le bonus compte au second décès",
  strike: () => "Plusieurs candidat.es meurent dans le même événement",
  deloyal: () => "Assassinat commis par un.e joueur.se. Remplace Pas naturel",
  injection_letale: () => "Condamné.e à mort : le décès ne rapporte rien",
  cheh: () => "Détesté.e par une grande majorité. Les joueur.ses qui ne l'ont pas dans leur liste gagnent 1 point",
  // Bonus de sélection
  aptonymes: (p) => `Au moins ${p.min ?? 6} noms qui collent au métier, comme un boulanger nommé Dupain`,
  hipster: () => "Aucun.e de tes candidat.es n'est dans une autre liste",
  midi_zouzous: () => "Tu as le ou la plus jeune de toutes les listes",
  chiffres_lettres: () => "Tu as le ou la plus âgé.e de toutes les listes",
  homophile: (p) => `Au moins ${p.min ?? 10} candidat.es qui partagent un même prénom ou un même nom`,
  // Événements spéciaux
  first_blood: () => "Tu as le premier décès de la partie",
  voiture_balai: () => "Tu as le dernier décès de la partie",
  trick_or_treat: () => "Le 31 octobre à 23h59, le ou la dernier.e à avoir marqué prend ces points au leader",
  lanterne_rouge: () => "Tu es en dernière position le 25 décembre à minuit",
  clitis_wood: () => "Par Normie de ta liste encore vivant.e à la fin de la partie",
  death_note: () => "Tu as le plus de candidat.es mort.es à la fin de la partie (ex æquo : chacun.e marque)",
  quine: () => "Une ligne complète de ton carton : chaque ligne compte, le jour du décès qui la complète. Un.e candidat.e déjà mort.e avant la partie occupe sa case",
  anonyme: () => "Un.e anonyme homonyme d'un.e de tes candidat.es meurt : prouve-le avec une coupure de presse. Une fois par liste, validé par un admin",
};

export const explain = (code: string, params: Params | undefined, description: string | null) => TEXTS[code]?.(params ?? {}) ?? description;

/** Regroupe des éléments du barème par code. Un code inconnu (ajouté par une migration) va dans « Autres » : rien ne disparaît. */
export function groupByCode<T extends { code: string }>(items: T[], groups: { title: string; codes: string[] }[]): { title: string; items: T[] }[] {
  const known = new Set(groups.flatMap((g) => g.codes));
  return [
    ...groups.map((g) => ({ title: g.title, items: items.filter((i) => g.codes.includes(i.code)) })),
    { title: "Autres", items: items.filter((i) => !known.has(i.code)) },
  ].filter((g) => g.items.length > 0);
}

export const CRITERIA_GROUPS = [
  { title: "Naissance", codes: ["millesime", "astrologie", "bonne_etoile"] },
  { title: "Noms", codes: ["cas_k", "homophile", "aptonymes", "alain_rey"] },
  { title: "Catégories", codes: ["panel", "monomaniaque", "entresoi"] },
  { title: "Nationalités", codes: ["auberge_espagnole", "nationalisme"] },
  { title: "Femmes, hommes", codes: ["girl_power", "boys_band"] },
  { title: "Métier et entourage", codes: ["grosses_tetes", "nepo_baby"] },
  { title: "Comparé aux autres listes", codes: ["hipster", "midi_zouzous", "chiffres_lettres"] },
  { title: "Malus", codes: ["zombie", "reboot", "retard"] },
];

/** Multiplicateurs et événements qui se jouent dès le choix des candidats, pas au moment du décès. */
export const CHOICE_CODES = ["evidence", "normie", "clitis_wood", "delit_initie", "en_famille"];
