/**
 * Les succès : noms, emojis et conditions affichées. Partagé serveur / navigateur.
 * Les conditions sont vérifiées dans `scoring/achievements.ts` ; ajouter un succès = une ligne ici + sa règle là-bas.
 * Un code déjà en ligne ne se renomme pas : il est enregistré en base (`achievements.code`).
 */
export const SUCCES = [
  {
    titre: "Ma liste",
    succes: [
      { code: "presse", emoji: "🥇", nom: "Pressé d'en finir", condition: "Premier à rendre sa liste" },
      { code: "dernieres_volontes", emoji: "⏰", nom: "Dernières volontés", condition: "Liste rendue dans les dernières 24 h" },
      { code: "cumulard", emoji: "🧮", nom: "Cumulard", condition: "5 bonus de sélection sur la même liste" },
    ],
  },
  {
    titre: "Les décès",
    succes: [
      { code: "premiere_pelletee", emoji: "⚰️", nom: "Première pelletée", condition: "1 décès" },
      { code: "caveau_familial", emoji: "🪦", nom: "Caveau familial", condition: "3 décès" },
      { code: "fosse_commune", emoji: "🕳️", nom: "Fosse commune", condition: "5 décès" },
      { code: "hecatombe", emoji: "💀", nom: "Hécatombe", condition: "10 décès" },
      { code: "quine", emoji: "➖", nom: "Quine", condition: "Une ligne complète du carton (4 morts)" },
      { code: "double_quine", emoji: "🟰", nom: "Double quine", condition: "Deux lignes complètes" },
      { code: "carton_plein", emoji: "🎱", nom: "Carton plein", condition: "Les 20 sont morts" },
    ],
  },
  {
    titre: "Tableau de chasse",
    succes: [
      { code: "nez_creux", emoji: "👃", nom: "Nez creux", condition: "Un mort que personne d'autre n'avait" },
      { code: "vin_de_garde", emoji: "🍷", nom: "Vin de garde", condition: "Un centenaire" },
      { code: "parti_trop_tot", emoji: "🥀", nom: "Parti trop tôt", condition: "Un mort de moins de 40 ans" },
      { code: "grand_ecart", emoji: "🤸", nom: "Grand écart", condition: "50 ans d'écart entre deux morts" },
      { code: "tour_du_monde", emoji: "🌍", nom: "Tour du monde", condition: "Des morts de 5 nationalités" },
      { code: "loi_des_series", emoji: "🎳", nom: "Loi des séries", condition: "3 décès en 30 jours" },
      { code: "spare", emoji: "✌️", nom: "Spare", condition: "Deux décès d'affilée, sans autre mort entre les deux" },
      { code: "jackpot", emoji: "💰", nom: "Jackpot", condition: "50 points ou plus sur un seul décès" },
      { code: "tout_ca_pour_ca", emoji: "🥜", nom: "Tout ça pour ça", condition: "Un décès qui rapporte moins de 2 points" },
    ],
  },
  {
    titre: "Jokers",
    succes: [
      { code: "madame_irma", emoji: "🔮", nom: "Madame Irma", condition: "Bernadette réussi" },
      { code: "trois_jours_pres", emoji: "😩", nom: "À trois jours près", condition: "Bernadette raté de 3 jours maximum" },
      { code: "voeu_exauce", emoji: "🕯️", nom: "Vœu exaucé", condition: "Crève, salaud.e ! réussi" },
      { code: "bons_comptes", emoji: "🤝", nom: "Les bons comptes", condition: "Les deux Complicités ont payé" },
      { code: "coup_de_poignard", emoji: "🗡️", nom: "Coup de poignard", condition: "Le Jeand'O a touché sa cible" },
    ],
  },
  {
    titre: "Classement",
    succes: [
      { code: "sur_le_trone", emoji: "👑", nom: "Sur le trône", condition: "Premier au classement, même un jour" },
      { code: "remontada", emoji: "🚀", nom: "Remontada", condition: "15 places gagnées d'un coup" },
      { code: "poulidor", emoji: "🚴", nom: "Poulidor", condition: "Finir 2e" },
      { code: "grande_faucheuse", emoji: "☠️", nom: "Grande Faucheuse", condition: "Gagner la saison" },
    ],
  },
] as const satisfies readonly { titre: string; succes: readonly { code: string; emoji: string; nom: string; condition: string }[] }[];

export type SuccesDef = (typeof SUCCES)[number]["succes"][number];
export type SuccesCode = SuccesDef["code"];

/** Tous les succès, à plat, dans l'ordre d'affichage. */
export const TOUS_LES_SUCCES: SuccesDef[] = SUCCES.flatMap((g): SuccesDef[] => [...g.succes]);

/** Dernier changement de règle des succès : ils se recalculent à la première visite d'un admin après cet instant (prévoir le temps du déploiement). */
export const SUCCES_MAJ = "2026-12-19T23:30:00Z";
