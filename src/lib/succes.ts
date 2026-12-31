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
      { code: "ehpad", emoji: "🧓", nom: "EHPAD", condition: "Âge moyen de ta liste au-dessus de 80 ans" },
      { code: "kamikaze", emoji: "🪂", nom: "Kamikaze", condition: "Âge moyen de ta liste sous 50 ans" },
      { code: "necromancien", emoji: "🧟", nom: "Nécromancien", condition: "3 Zombies dans ta liste" },
      { code: "faux_depart", emoji: "💦", nom: "Précoce", condition: "Un candidat mort avant le 1er janvier, liste déjà validée" },
      { code: "consensuel", emoji: "🐑", nom: "Consensuel", condition: "Tous tes candidats sont aussi cités par d'autres joueurs" },
      { code: "super_normie", emoji: "👍", nom: "Normie fait des vidéos", condition: "5 Normies ou plus dans ta liste" },
      { code: "copier_coller", emoji: "👯", nom: "Copier-coller", condition: "10 candidats en commun avec un autre joueur" },
      { code: "club_des_cent", emoji: "💯", nom: "Club des cent", condition: "4 centenaires dans ta liste" },
      { code: "soldat_inconnu", emoji: "🪖", nom: "Soldat inconnu", condition: "Au moins 15 candidats de ta liste créés par toi, absents de la base" },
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
      { code: "toujours_debout", emoji: "🕊️", nom: "Toujours debout", condition: "Finir la saison sans un seul mort" },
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
      { code: "loi_des_series", emoji: "🔁", nom: "Loi des séries", condition: "3 décès en 30 jours" },
      { code: "spare", emoji: "✌️", nom: "Spare", condition: "Deux morts cités d'affilée sur ta liste" },
      { code: "strike", emoji: "🎳", nom: "Strike", condition: "Trois morts cités d'affilée sur ta liste" },
      { code: "double", emoji: "👥", nom: "Doublé", condition: "Deux de tes candidats meurent le même jour" },
      { code: "bon_anniversaire", emoji: "🎂", nom: "Bon anniversaire", condition: "Un candidat meurt le jour de son anniversaire" },
      { code: "sur_le_fil", emoji: "🏁", nom: "Sur le fil", condition: "Un décès le 31 décembre" },
      { code: "tir_groupe", emoji: "🎯", nom: "Tir groupé", condition: "3 morts de la même catégorie" },
      { code: "cocorico", emoji: "🐓", nom: "Cocorico", condition: "5 morts français" },
      { code: "generation_bingo", emoji: "🪜", nom: "Génération bingo", condition: "Des morts dans 4 tranches d'âge différentes" },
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
      { code: "cheh", emoji: "😈", nom: "Cheh !", condition: "Un vote Cheh gagné sur un de tes candidats" },
      { code: "increvable", emoji: "🧱", nom: "Increvable", condition: "Ton Crève, salaud.e ! n'a pas marché" },
      { code: "complice_malgre_lui", emoji: "🎁", nom: "Complice malgré lui", condition: "Quelqu'un a gagné des points grâce à une Complicité sur ton candidat" },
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
export const SUCCES_MAJ = "2026-12-31T23:00:00Z";
