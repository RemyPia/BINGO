/**
 * Page « Saisons et palmarès » (menu, /saisons et /saisons/[annee]).
 * Masquée pour 2027, première saison de l'appli : il n'y a encore rien à y montrer.
 * Passer à `true` pour la remettre (prévu en 2028).
 */
export const SAISONS_VISIBLES: boolean = false;

/**
 * Page admin « Journal et export » (menu, /admin/journal et les CSV de /admin-export/[type]).
 * Masquée depuis le 17 déc. 2026. La base continue d'enregistrer le journal (`audit_logs`).
 * Passer à `true` pour la remettre.
 */
export const JOURNAL_VISIBLE: boolean = false;
