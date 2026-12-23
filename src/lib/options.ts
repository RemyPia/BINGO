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

/**
 * Notifs sur l'écran verrouillé (21-22 déc. 2026). Clé publique VAPID : elle n'a rien de secret.
 * La clé privée et le secret partagé avec la base sont dans les réglages de Netlify (VAPID_PRIVATE_KEY, PUSH_SECRET).
 */
export const VAPID_PUBLIC_KEY = "BEijOX4h0NFxsbrdg32zmXKUZ7g58VNuM7Xd1OCmNmj9UBgqsj0gOkB1Ius2Eh9OGr8eY09XP0stwDfd9NHZjEA";

/**
 * `true` depuis le 22 déc. 2026 (test de Rémy concluant) : tous les joueurs voient « Activer les notifs ». `false` : admins seulement.
 */
export const PUSH_POUR_TOUS: boolean = true;

/**
 * Hall of Fame : un mort absent de la base n'y figure que s'il était assez connu en France, soit au moins autant de
 * consultations de sa page Wikipédia en français dans les 60 jours avant sa mort (1 000 = environ 17 par jour).
 */
export const VUES_CONNU = 1000;
