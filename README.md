# Bingo de la Mort — v2

Appli web privée, pensée pour mobile : listes de 20 candidats, décès, jokers, vote Cheh, classement.
Next.js 16 (App Router) + Supabase (Postgres, Auth, RLS).

Cette branche `v2` ne touche pas au site v1 en ligne.

## État du lot 1

| Fait | À venir |
|---|---|
| Schéma complet de la base, RLS, journal d'audit | Ma liste (ajout, soumission), Ajouter un candidat |
| Inscription par code d'accès (vérifié par la base), connexion par pseudo + code à 4 chiffres | Validation des listes, saisie des décès, vote Cheh |
| Moteur de calcul paramétrable + tests | Jokers, Stats, Hall of Fame, profils, notifications |
| Accueil (rang, points, carton), Classement, Plus, Règles du jeu | Import Wikidata, avatars (WebP 300 px), export |
| Barème admin : modification, activation, versions, recalcul | Déploiement |

## Installation

1. Créer un projet Supabase (région UE : Francfort ou Paris).
2. Appliquer les migrations de `supabase/migrations`, dans l'ordre :
   - avec la CLI : `npx supabase link --project-ref <ref>` puis `npx supabase db push` ;
   - ou en collant chaque fichier dans le SQL Editor du tableau de bord.
3. Copier `.env.example` en `.env.local` et remplir l'URL et la clé publishable du projet.
4. `npm install` puis `npm run dev`.

### Mode démo (phase de retours, actif par défaut)

On s'inscrit sans le code du bingo et on choisit **Joueur** ou **Admin**. La connexion est la même que pour les vrais comptes.

- Pour passer en fonctionnement normal : `update app_settings set demo_mode = false;`
- Admin › **Base de personnalités** : import Wikidata (personnalités vivantes avec photo, par paquets, depuis le navigateur de l'admin). Relançable sans doublons.
- Admin › **Démo** : `seed_demo()` crée 8 faux joueurs aux listes verrouillées et 11 décès dans leurs listes (âges variés, candidats partagés, Pas naturel, Cheh, Délit d'initié, Complicité, Jeando), passe la saison en cours, puis l'appli calcule le classement ; `clear_demo()` efface tout.

### Connexion : pseudo + code à 4 chiffres

Pas d'adresse email, donc aucun réglage SMTP, Redirect URL ou connexion anonyme dans Supabase (le fournisseur **Email** doit juste rester activé, comme par défaut).

- La base crée le compte avec une adresse interne (`<id>@joueur.invalid`) et un mot de passe aléatoire renouvelé à chaque connexion : `create_player()`, `pin_login()` (migration `20261216000001_pseudo_pin.sql`).
- Les codes sont hachés dans `player_pins`, illisible par l'API. 5 essais ratés bloquent le pseudo 5 min, puis 10, 20, 40 et 60 min.
- Code oublié : Admin › Saison, joueurs et accès › ⋯ › **Donner un nouveau code**. Chacun peut changer le sien dans Mon compte.

### Premier compte et code d'accès

- Le **tout premier compte créé devient admin**, sans code d'accès.
- Ensuite, chaque inscription exige le code de la saison. En attendant l'écran admin, le régler dans le SQL Editor (code en majuscules) :
  ```sql
  update seasons
  set registrations_open = true,
      access_code_hash = extensions.crypt('MORT-2027', extensions.gen_salt('bf'))
  where year = 2027;
  ```
  Le code est stocké haché, insensible à la casse et aux espaces autour.

### Polices

Tusker Grotesk est sous licence payante : ses fichiers ne sont pas dans le dépôt. Déposer les `.woff2` dans `public/fonts/` (noms dans `public/fonts/LISEZMOI.txt`). Sans eux, Anton prend le relais.

## Barème : tout se change sans toucher au code

Le barème est une donnée de saison (`rule_sets`, `age_brackets`, `modifiers`, `selection_criteria`). La saison 2027 est créée avec le barème 2026 **en brouillon**. Les points encore ouverts sont des réglages de l'écran Barème :

| Point ouvert | Réglage | Valeur par défaut |
|---|---|---|
| Combinaison des multiplicateurs | Multiplier / Additionner | Multiplier |
| Malus 90-99 ans | Tranche « À définir » | vide : ×1 et alerte au calcul |
| Plafond des points de sélection | Plafond (vide = aucun) | 24 |
| Compte à rebours | S'ajoute au décès / Remplace le décès | S'ajoute |
| Cheh | Seuil, % des joueurs ou des votants, +1 pour tous ou sauf titulaires | > 50 % des joueurs, +1 pour tous |

« Additionner » suit une hypothèse provisoire (chaque multiplicateur ajoute son écart à 1 : ×3 et ×5 donnent ×7). Elle est isolée dans `combine()` (`src/lib/scoring/engine.ts`) et se change en une ligne quand la règle sera tranchée.

Un barème **activé** est verrouillé par la base. Pour le changer : « Nouvelle version », qui crée un brouillon copié. Chaque recalcul est archivé (`score_runs`) : l'historique n'est jamais écrasé.

## Tests

```bash
npm test          # moteur de calcul + base de données (PGlite, sans Docker)
npm run typecheck
npm run lint
```

Les tests de base rejouent toutes les migrations dans un Postgres embarqué (PGlite) avec un faux schéma `auth`, puis vérifient : connexion par pseudo + code et blocage des essais, inscription par code, 21e candidat refusé, doublon refusé, listes cachées avant la révélation, Complicité sur sa propre liste refusée, décès en double refusé, journal d'audit non modifiable, barème verrouillé après activation.

## Arborescence

```
supabase/migrations/   schéma, sécurité (RLS), barème par défaut
src/lib/scoring/       moteur de calcul (fonction pure) et ses tests
src/lib/data.ts        accès aux données côté serveur
src/app/(auth)/        connexion, inscription
src/app/(jeu)/         écrans du jeu et administration
src/components/        ciel de nuit, logo, carton, barre d'onglets, barème
tests/db/              tests de la base
```
