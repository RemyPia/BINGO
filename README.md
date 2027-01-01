# Bingo de la Mort — v2

Appli web privée, pensée pour mobile : listes de 20 candidats, décès, jokers, vote Cheh, classement.
Next.js 16 (App Router) + Supabase (Postgres, Auth, RLS).

Cette branche `v2` ne touche pas au site v1 en ligne.

## État du lot 1

| Fait | À venir |
|---|---|
| Schéma complet de la base, RLS, journal d'audit | Ma liste (ajout, soumission), Ajouter un candidat |
| Inscription par code d'accès (vérifié par la base), connexion par pseudo + code à 4 chiffres | Validation des listes, saisie des décès, vote Cheh lancé par l'admin |
| Moteur de calcul paramétrable + tests | Jokers, Stats, Hall of Fame, profils, notifications |
| Accueil (rang, points, carton), Classement, Règles du jeu | Import Wikidata, avatars (WebP 300 px), export |
| Barème versionné en base, recalcul automatique | Déploiement |

## Installation

1. Créer un projet Supabase (région UE : Francfort ou Paris).
2. Appliquer les migrations de `supabase/migrations`, dans l'ordre :
   - avec la CLI : `npx supabase link --project-ref <ref>` puis `npx supabase db push` ;
   - ou en collant chaque fichier dans le SQL Editor du tableau de bord, un par un (`20261216000002` doit être exécuté seul avant `20261216000003`).
3. Copier `.env.example` en `.env.local` et remplir l'URL et la clé publishable du projet.
4. `npm install` puis `npm run dev`.

### Base de personnalités

Admin › **Autres outils** › **Base de personnalités** : refait la base depuis le navigateur de l'admin (voir ci-dessous). **Autres outils** donne aussi accès à « Anonyme mais pourtant ».

### Connexion : pseudo + code à 4 chiffres

Pas d'adresse email, donc aucun réglage SMTP, Redirect URL ou connexion anonyme dans Supabase (le fournisseur **Email** doit juste rester activé, comme par défaut).

- La base crée le compte avec une adresse interne (`<id>@joueur.invalid`) et un mot de passe aléatoire renouvelé à chaque connexion : `create_player()`, `pin_login()` (migration `20261216000001_pseudo_pin.sql`).
- Les codes sont dans `player_pins`, illisible par l'API ; seuls les admins les lisent, par `admin_player_pins()` (migration `20261217000001_codes_admin.sql`). 5 essais ratés bloquent le pseudo 5 min, puis 10, 20, 40 et 60 min.
- Code oublié : Admin › Saison, joueurs et accès, colonne **Code**. Un « ? » se remplit à la prochaine connexion du joueur. Pseudo bloqué ou code inconnu : ⋯ › **Donner un nouveau code**. Chacun peut changer le sien dans Mon compte.
- Supprimer un joueur : Admin › Saison, joueurs et accès › ⋯ › **Supprimer le joueur** (`delete_player()`, admins seulement, pas sur soi-même). Compte, liste, jokers et points sont effacés définitivement, les points des autres sont recalculés, le palmarès garde le nom.

### Premier compte et code d'accès

- Notifs sur l'écran verrouillé (migration `20261222000001_notifs_ecran_verrouille.sql`) : « Sur ce téléphone » dans Notifications et carte « Activer les notifs » sur l'accueil (tous les joueurs ; `PUSH_POUR_TOUS = false` dans `src/lib/options.ts` les réserve aux admins). Chaque ajout de notification déclenche `push_notifications()`, qui appelle `/api/push` par pg_net avec les téléphones abonnés (`push_subscriptions`) ; la route envoie avec `web-push`. Décès : par défaut, seulement les morts de sa liste ; « Toutes les morts » (`notification_settings.all_deaths`) est décoché pour tous ; « Votes Cheh » (`cheh`), coché, prévient tous les joueurs quand un vote s'ouvre à la confirmation du décès (migration `20261222000002_notifs_mes_morts.sql`). Sonnent : décès, messages d'admin, listes validées ou refusées, jokers (`push_message()`). Réglages : Netlify `VAPID_PRIVATE_KEY` et `PUSH_SECRET` ; Vault `push_secret` (même valeur) et `push_url`. iPhone : iOS 16.4+, app installée sur l'écran d'accueil.
- Décès automatiques (migration `20261223000003_deces_auto.sql`) : toutes les 4 heures, pg_cron lance `check_deaths()`, qui appelle `/api/deces` (même secret et même site que les notifs). La route lit la catégorie « Décès en [mois] [année] » de Wikipédia en français et les dates de Wikidata (`src/lib/disparitions.ts`), puis `record_deaths()` range chaque mort. **Candidat d'au moins un joueur** : décès en brouillon et notif aux admins, qui ajoutent circonstances et vote Cheh puis confirment ; rien de visible pour les joueurs avant. **Dans la base, chez personne** : confirmé tout seul, compté dans le Hall of Fame, sans notif aux admins. **Absent de la base** : gardé dans `death_watch` (état `outside`), que seul le Hall of Fame lit ; ni fiche, ni décès, ni notif, aucun effet sur les points et les stats. Le Hall of Fame n'affiche que les plus connus en France : au moins `VUES_CONNU` (`src/lib/options.ts`, 1 000) consultations de leur page Wikipédia en français dans les 60 jours avant leur mort, mesurées par la route et rangées dans Netlify Blobs (`src/lib/notoriete-morts.ts`), rien dans la base. Le tout à partir d'un mois avant la saison. `death_watch` garde aussi les morts déjà traités : un brouillon supprimé ne revient pas. Personnes privées jamais rapprochées par le nom. Arrêter : `select cron.unschedule('deces-auto')`.
- Envoyer une notif : Admin › **Envoyer une notif** (`admin_send_notification()`, migration `20261221000001_notif_admin.sql`, admins seulement). À tous, à ceux dont la liste n'est pas soumise, ou à un joueur ; 200 caractères. Arrive dans l'appli seulement, quels que soient les réglages « Recevoir ». Chaque envoi est noté dans `audit_logs`.
- Le **tout premier compte créé devient admin**, sans code d'accès.
- Ensuite, chaque inscription exige le code du bingo de la saison (prénom et nom aussi). Il se règle dans Admin › Saison, joueurs et accès, ou dans le SQL Editor (code en majuscules) :
  ```sql
  update seasons
  set registrations_open = true,
      access_code_hash = extensions.crypt('MORT-2027', extensions.gen_salt('bf'))
  where year = 2027;
  ```
  Le code est stocké haché, insensible à la casse et aux espaces autour.

### Polices

Tusker Grotesk est sous licence payante : ses fichiers ne sont pas dans le dépôt. Déposer les `.woff2` dans `public/fonts/` (noms dans `public/fonts/LISEZMOI.txt`). Sans eux, Anton prend le relais.

## Accueil : « Du nouveau sur ton carton » et « Dernier parti »

- **Du nouveau** (`src/lib/nouveau.ts`, fonction pure testée) : un seul message sous le rang, la case concernée entourée en rose ; rien à dire, pas de bloc. Ordre : ce qui vient d'arriver (3 jours : Cheh gagné, quine, Jeand'O, décès), Bernadette (3 jours avant), anniversaires (changement de tranche d'âge 2 jours avant, puis anniversaire du jour ; jamais un mineur), Complicité posée chez soi (3 jours), quine à un mort près, Crève (30 derniers jours de la saison). La quine possible passe après les messages datés : elle peut rester vraie des semaines.
- **Dernier parti** (`src/lib/accueil.ts`) : dernier mort confirmé de la saison présent sur la liste d'au moins un joueur (les morts que personne n'avait n'y passent pas). Caché tant que le joueur n'a pas voté Cheh sur ce mort : il est alors dans le bandeau rose.
- **Tombe fleurie** (`src/components/tombe-fleurie.tsx`, `src/lib/fleurs.ts`) : toucher « Dernier parti » fait monter la tombe. Chaque joueur dépose une fleur par décès (rose, marguerite, tulipe, chrysanthème, ortie), visible par tous et modifiable. Aucun point. Table `event_flowers`, migration `20261231000002_fleurs.sql` : à appliquer avant la mise en ligne, sinon le panneau affiche « Les fleurs sont indisponibles pour le moment. ».
- Plus de bascule carton / liste ni de bouton « Ajouter un décès » sur l'accueil (demandé par Rémy le 23 déc.) ; le bouton est dans le menu Administration.

## Installation sur l'écran d'accueil

Dans un navigateur mobile, l'accueil affiche une carte « Installer l'app » (✕ la masque pour de bon sur l'appareil) et le menu garde l'entrée « Installer l'app ». Les deux disparaissent une fois l'app ouverte depuis l'écran d'accueil.

- Chrome, Edge, Samsung Internet : installation en un tap (événement `beforeinstallprompt`, gardé de côté par `src/lib/install-script.ts`). Sur ordinateur, l'entrée du menu n'apparaît que dans ce cas.
- iPhone et iPad : Apple ne permet pas de bouton, un panneau montre les étapes. Autres navigateurs Android : idem.
- Navigateurs intégrés à une autre app (Messenger, Teams…) : le panneau propose de copier le lien.

Fiche de l'app : `src/app/manifest.ts`. Icônes (tête de mort du logo) : `public/icones/` (dessin d'origine : `source.svg`), `src/app/apple-icon.png` ; onglet du navigateur, en version simplifiée : `src/app/icon.svg` et `src/app/favicon.ico`. Pas de mode hors ligne.

## Calendrier de la saison (décidé par Rémy le 19 déc.)

| Échéance | Date (heure de Paris) | Effet |
|---|---|---|
| Clôture des listes | 31 décembre à 23h59 | Une liste peut encore être composée et soumise jusqu'à la révélation, avec le malus Liste en retard (−2 points). Une liste refusée reste corrigeable jusqu'à la révélation |
| Révélation des listes | 1er janvier à 18h | Listes, classement et stats des autres visibles. Un brouillon ne se modifie plus et ne se soumet plus |
| Premiers jokers | 10 janvier à 23h59 | Bernadette, Crève, salaud.e ! et Complicité |
| Jeand'O | 20 janvier à 23h59 | Ouvre après les premiers jokers |

- Compte à rebours (jours, heures, minutes, secondes) sur l'accueil, Ma liste et Mes jokers : une seule échéance à la fois, dans l'ordre du tableau. À zéro, la page passe à la suivante. Une échéance de jokers disparaît une fois ses jokers joués.
- Un joker posé se modifie dans Mes jokers (MODIFIER) jusqu'à son échéance : candidat, joueur visé, date du Bernadette. Bloqué si le candidat visé est mort (décès à confirmer compris) ou si la date du Bernadette est arrivée. Fonction `change_joker`, migration `20261227000001_modifier_joker.sql`.
- Jokers des autres cachés à tous, admins compris, jusqu'à l'échéance des premiers jokers (règle de lecture `jokers_read`). Seule exception : un joker dont le candidat est mort, car il compte dans les points. Les joueurs visés par une Complicité sont prévenus le lendemain matin de l'échéance (`announce_complicites`, tâche pg_cron `annonce-complicites`). Migration `20261227000002_jokers_caches.sql`.
- Page Bernadette (`/bernadette`, menu La ligue) : les Bernadette de tous les joueurs, le prochain en grand (tous ceux du même jour), puis les suivants par date. Un Bernadette en sort le lendemain de sa date ou dès que son candidat est mort. Fermée jusqu'à l'échéance des premiers jokers. Logique dans `src/lib/bernadette.ts`.
- Points des jokers (`src/lib/joker-points.ts`) : dans SES JOKERS (Profil joueur) et Mes jokers, à droite de chaque joker joué, avec le total au-dessus. Lus dans le dernier calcul (`scores`, `kind = 'joker'`). Bernadette raté : 0, dès que le candidat meurt un autre jour ou plus de 2 jours après la date prédite (le temps de confirmer un décès). Jeand'O : jamais de points.
- Dates modifiables dans Admin › Saison, joueurs et accès (révélation à 18h, échéances à 23h59). Une saison créée sans ces dates reçoit le 31 décembre à 23h59 et le 1er janvier à 18h.
- En mode démo, rien n'est bloqué. Effacer la démo remet la révélation au 1er janvier à 18h.
- Migration `20261219000002_calendrier_2027.sql`, logique dans `src/lib/calendar.ts`.

## Saison suivante : on la prépare pendant que l'autre se termine

Deux saisons au plus sont ouvertes (`status <> 'archived'`) : la plus ancienne est la saison **en cours** (`getCurrentSeason`, `current_season_id()`), l'autre la saison **à venir** (`getNextSeason`). Les listes se composent et se valident toujours pour la plus récente des deux (`getListSeason`).

1. En décembre : Admin › Saison et joueurs › **Préparer la saison 2028**. `create_season()` copie le barème et le calendrier de 2027, inscrit tous les joueurs et ferme les inscriptions 2027. Vérifier les dates, créer un code pour les nouveaux.
2. Les joueurs composent « Ma liste 2028 » pendant que 2027 se joue encore. Les règles et les jokers ont un onglet par saison.
3. La date d'un décès décide de sa saison : après le 31 décembre, il compte pour 2028. Un mort de 2027 encore présent dans une liste 2028 est un Zombie.
4. Début janvier, une fois les derniers décès de décembre saisis : **Clôturer et archiver la saison 2027**. Le dernier calcul part tout seul, le podium entre au palmarès et 2028 devient la saison en cours.

La page « Saisons et palmarès » est masquée pendant la saison 2027 (menu et adresses `/saisons`). Pour la remettre : `SAISONS_VISIBLES = true` dans `src/lib/options.ts`. L'archivage enregistre le podium dans tous les cas.

La page admin « Journal et export » est masquée elle aussi (menu, `/admin/journal` et exports CSV `/admin-export/…`). Pour la remettre : `JOURNAL_VISIBLE = true` dans le même fichier. La base continue d'enregistrer le journal (`audit_logs`).

Migration `20261217000002_saison_suivante.sql`, tests `tests/db/saison-suivante.test.ts` et `tests/saison-suivante.test.ts`.

## Photos des personnalités

- **Cadrage** (`src/lib/cadrage.ts`) : position et zoom sont rangés à la fin de `photo_path` (`…jpg#cadre=x,y,zoom`), que le navigateur ignore au chargement. Toute photo s'affiche avec le composant `Photo` (ou `Stele`), qui l'applique. Sans cadrage : centrée, calée en haut.
- **Onglet Sans photo** (Admin › Personnalités) : copier le nom, coller le lien, zoomer, cadrer, enregistrer. CHERCHER LES PHOTOS interroge Wikidata depuis le navigateur de l'admin (`src/lib/photos-wikidata.ts`) ; « sûre » = date de naissance identique au jour près. Rien n'est enregistré sans validation. Personnes privées et mineurs exclus de la recherche.

## Doublons de personnalités

Admin › Personnalités › **Doublons** : `personality_duplicates()` compare les fiches ajoutées à la main (sans `wikidata_id`) entre elles et avec toute la base. Deux fiches Wikidata ne sont jamais proposées. Motifs : même date de naissance et nom ressemblant, même nom (ou mots inversés), une lettre d'écart, noms proches la même année. **Garder celle-ci** appelle `merge_personalities()`, comme « Fusionner avec un doublon » de la fiche : tout passe ou rien, refusé si un joueur a les deux dans sa liste ou si chaque fiche a un décès. **Pas un doublon** est gardé dans `personality_not_duplicates`. Migration `20261223000002_doublons.sql`, tests `tests/db/doublons.test.ts`.

## Base de personnalités (20 000 noms)

Admin › **Base de personnalités** › Importer la base. Compter 15 à 30 minutes, page ouverte ; un import interrompu reprend où il en était (7 jours).

1. **Viviers** (`src/lib/wikidata.ts`) : un appel QLever par nationalité, vivants et morts des 10 dernières années, avec photo, date de naissance et page Wikipédia en français. Nom : français, sinon « mul » (toutes langues, où Wikidata range de plus en plus de noms), anglais, titre de la page.
2. **Notoriété** (`src/lib/pageviews.ts`) : consultations de la page Wikipédia en français sur 60 jours, gardées dans `personalities.notoriety`. Une page sans réponse est redemandée jusqu'à 12 fois, puis citée dans le journal de l'import. La recherche affiche les plus connus d'abord.
3. **Choix** (`src/lib/selection.ts`) : 18 000 places au prorata du tableau des nationalités (`weight` dans `BATCHES`), 2 000 pour les autres pays (200 par pays au plus). Dans chaque nationalité, 25 % de sportifs au maximum, dont 5 % de footballeurs. Un binational compte une seule fois.
4. **Enregistrement** (`import_personalities()` puis `finish_import()`, migration `20261217000010_import_20000.sql`) : les anciennes fiches non retenues sont supprimées à la toute fin, et seulement si l'import est complet. Restent toujours celles d'une liste ou d'un décès, créées par un joueur ou corrigées par un admin.

## Candidats déjà morts (Zombie : −1 chacun)

- `personalities.death_date` (migration `20261217000003_deces_connus.sql`) : mort d'avant la saison, remplie par l'import ou par un admin sur la fiche (cas d'un candidat créé par un joueur). Les décès survenus pendant une saison passent toujours par `events`.
- Le joueur n'est pas prévenu : recherche, Ma liste, accueil et jokers montrent le candidat comme un vivant jusqu'à la validation de sa liste. La date de mort est aussi retirée des descriptions importées. Les admins voient « Décédé » à la validation.
- Mort depuis le début de la saison : marqué décédé dans la recherche et impossible à ajouter.

## Message joint à la liste

« Soumettre ma liste » ouvre un panneau avec un message facultatif aux admins (500 caractères), pour signaler les bonus qu'ils jugent eux-mêmes (critères `evaluation = 'admin'` : Nepo baby, Méta Grosses Têtes…). Il s'affiche en haut de « Valider une liste ». Table `list_messages` (migration `20261217000008_message_liste.sql`), lisible seulement par son auteur et les admins, figée une fois la liste soumise et reprise si la liste est refusée.

## Succès

48 succès, sans aucun point. Page **Succès** du menu (les siens, avec ceux qui restent à débloquer) et bloc « Succès » sur le profil de chaque joueur (seulement ceux débloqués).

- Noms, emojis et conditions affichées : `src/lib/succes.ts`. Règles : `computeAchievements()` (`src/lib/scoring/achievements.ts`), fonction pure testée comme le moteur de points.
- Enregistrés dans `achievements` (migration `20261217000009_succes.sql`) à chaque recalcul des points et à chaque validation ou refus de liste. Un décès corrigé ou supprimé retire donc les succès qui en dépendaient.
- Mêmes droits de lecture que les points : ceux des autres n'apparaissent qu'à la révélation des listes.

| Point | Choix |
|---|---|
| Candidats déjà morts (Zombies) | Ne comptent pas comme des décès. Pour Quine, Double quine et Carton plein, leur case compte (ils ont leur jeton), mais il faut au moins un décès de la saison dans la ligne : une ligne de Zombies seuls ne donne rien |
| Jeton des Zombies | Tête de zombie rouge translucide à la mâchoire décrochée (`JetonZombie`, choisi par Rémy le 29 déc. 2026), un peu plus petite que les jetons des vrais décès. Un Précoce garde un jeton normal |
| Zombies au tirage du carton | Jamais deux sur la même ligne, pour éviter une quine trop facile (décidé par Rémy le 29 déc. 2026). Au-delà de 5, répartis au plus juste : il n'y a que 5 lignes. Fonction `spread_early_deaths`, appelée par `shuffle_list_slots` à la validation. Migration `20261229000001_zombies_lignes.sql` |
| Règle d'un succès modifiée | Mettre `SUCCES_MAJ` (`src/lib/succes.ts`) à une heure juste après le déploiement : les succès se recalculent à la première visite d'un admin |
| Pressé d'en finir | L'heure de la dernière soumission compte (une liste refusée puis renvoyée repart de zéro). Attribué une fois la liste validée |
| Quine | Une rangée horizontale du carton (cases 1-4, 5-8…) |
| Tour du monde | Double nationalité : une seule retenue par mort, comme pour Auberge espagnole |
| Spare, Strike | Parmi les morts cités (sur au moins une liste), deux (Spare) ou trois (Strike) décès confirmés de la saison qui se suivent, tous sur la liste du joueur. Un mort que personne n'avait ne compte pas ; un mort cité par d'autres, entre deux, casse la série. Deux morts le même jour comptent comme qui se suivent |
| EHPAD, Kamikaze | Âge moyen de toute la liste (Zombies compris) au début de la saison, comme la tuile « Âge moyen des listes » des Stats : plus de 80 ans / moins de 50 ans. Attribué une fois la liste validée |
| Nécromancien | 3 candidats déjà morts avant la saison (Zombies) dans la liste. Attribué une fois la liste validée |
| Précoce (code `faux_depart`) | Candidat mort avant la saison, dont le décès a été enregistré (Saisir un décès) après la validation de la liste. Pas de malus Zombie dans ce cas, et il ne compte pas pour Nécromancien. Une liste refusée puis revalidée après le décès redevient un cas de Zombie. Décidé par Rémy le 21 déc. |
| Consensuel | Chaque candidat de la liste (Zombies compris) est sur au moins une autre liste validée, pas forcément la même. Daté du jour où le dernier candidat a été cité ailleurs. Ajouté à la demande de Rémy le 29 déc. |
| Normie fait des vidéos (code `super_normie`) | 5 Normies ou plus dans la liste, Zombies compris. Même seuil que le barème : un Normie est sur 10 listes validées ou plus, celle du joueur comprise. Daté du jour où le 5e est devenu Normie. Demandé et nommé par Rémy le 30 déc. |
| Copier-coller | 10 candidats ou plus en commun avec un même joueur. Les deux joueurs le gagnent, daté du jour où la seconde liste a été rendue. Demandé par Rémy le 31 déc. |
| Club des cent | 4 candidats de 100 ans ou plus au début de la saison (pour un candidat déjà mort : à sa mort). Demandé par Rémy le 31 déc. |
| Soldat inconnu | Au moins 15 candidats de sa liste dont le joueur a lui-même créé la fiche (`personalities.created_by`). Une fiche créée puis retirée de la liste, créée par un autre joueur, ou fusionnée avec une fiche de la base ne compte pas. Demandé par Rémy le 31 déc. |
| Toujours debout | Aucun mort de la saison sur sa liste, attribué après la fin de la saison. Un Zombie ou un Précoce ne compte pas comme un mort. Demandé par Rémy le 31 déc. |
| Génération bingo | Des morts dans 4 des 7 tranches d'âge du barème (âge au décès). Demandé par Rémy le 31 déc. |
| Bon anniversaire | Le candidat meurt le jour de son propre anniversaire (à ne pas confondre avec l'événement Envoie KDO, l'anniversaire du joueur) |
| Tir groupé | Catégorie choisie par le joueur dans Ma liste, sinon celle de la fiche |
| Cocorico | Binational : la nationalité retenue par le joueur ; sans choix, il compte s'il est aussi français |
| Cheh ! | Vote Cheh gagné sur un décès d'un candidat de sa liste |
| Increvable | Crève, salaud.e ! dont le candidat a fini l'année : attribué après la fin de la saison |
| Complice malgré lui | Pour le joueur qui avait le candidat, quand la Complicité d'un autre a rapporté des points |
| Jackpot, Tout ça pour ça | Total gagné sur le décès, jokers et événements spéciaux compris (un Bernadette réussi donne donc aussi le Jackpot) |
| Sur le trône | À partir du premier décès de la saison : avant, le classement ne tient qu'aux bonus de sélection |
| Remontada | 15 places entre deux jours où des points tombent : il faut au moins 16 joueurs classés |
| Poulidor, Grande Faucheuse | Attribués après la fin de la saison. Les ex æquo gagnent tous |

## Stats : tableau de bord

Page `/stats`, visible à la révélation des listes (avant pour les admins). Tuiles numérotées, chiffres en Space Mono.

| Tuile | Calcul |
|---|---|
| 01 Jours sans décès | Depuis le dernier décès confirmé de la saison parmi les candidats des joueurs, les autres morts ne comptent pas (ou depuis le début de la saison). Record : plus longue période sans décès, en cours comprise. Cases des 30 derniers jours |
| 02 Âge moyen au décès | Tous les décès confirmés de la saison, cités ou non, comparés à l'âge moyen des candidats (début de saison) |
| 03 Mortalité des listes | Cases des listes dont le candidat est mort pendant la saison / toutes les cases |
| 04 Âges : choisis vs morts | % par tranche de 10 ans, candidats uniques (âge au début de la saison) et morts (âge au décès) |
| 05-07 Plus vieux, plus jeunes, plus cités | Candidats encore en vie |
| 08 Hommes / femmes | Grille de 100 cases, chaque candidat compte une fois |
| 09 Âge moyen des listes | Repliée par défaut. De la liste la plus âgée (EHPAD) à la plus jeune (KAMIKAZE) |
| 10 Nationalités | Repliée par défaut. Top 10, code pays en 3 lettres, un binational compte dans ses deux pays |
| 11 Classement projeté | Repliée par défaut. Points actuels + pour chaque candidat vivant : probabilité de mourir d'ici la fin de la saison × points potentiels (base × tranche d'âge). Jokers, circonstances et Cheh ne sont pas comptés |

Les listes de jokers ne sont plus dans les Stats (18 déc.).

Probabilités de décès : `src/lib/mortality.ts`, quotients de mortalité par âge et sexe arrondis des tables INSEE, un relevé tous les 5 ans (15 à 105 ans), interpolés entre deux relevés ; sexe inconnu = moyenne hommes / femmes. Pour passer à la table complète par âge : remplacer `KNOTS` par les valeurs du fichier INSEE « Quotients de mortalité par sexe et âge » (DEC3), en probabilité (et non pour 100 000).

## Nombre de joueurs : prévu pour 100

Pas de maximum dans l'appli. Supabase renvoie 1 000 lignes au plus par lecture, sans prévenir, et refuse les adresses trop longues. Toute lecture qui grandit avec le nombre de joueurs (listes, jokers, scores, votes) passe donc par `readAll` ou `readByIds` (`src/lib/supabase/read-all.ts`). Si une partie des listes est illisible, le calcul des points s'arrête et garde le classement précédent. Test : `tests/cent-joueurs.test.ts`.

### Stats et Hall of Fame : lectures gardées une minute

Une fois les listes révélées, les données communes de ces deux pages passent par `lecturePartagee` (`src/lib/lecture-partagee.ts`) : une minute en mémoire, et dans Netlify Blobs (`lectures-partagees`) pour les partager entre serveurs. C'est une visite qui déclenche la lecture ; sans visiteur, la base n'est pas lue. Un décès confirmé peut donc apparaître avec une minute de retard sur ces deux pages. Avant la révélation (et 30 s après), jamais de partage : les droits de chacun s'appliquent. Si le stockage ne répond pas en 0,6 s, la page lit la base directement. Ne jamais y mettre une donnée propre au joueur connecté. Forme des données changée : augmenter `VERSION`. Test : `tests/lecture-partagee.test.ts`.

### Barème et catégories : gardés une minute par serveur

Presque chaque page lit le barème (5 requêtes) et les catégories : `gardeCourte` (`src/lib/garde-courte.ts`) les garde une minute dans la mémoire du serveur. Le calcul des points lit toujours la base. Après une migration de barème, l'affichage peut avoir une minute de retard, jamais les points. Les liens vers les profils (Classement, Stats, fiches) ne sont pas préchargés : plus de 100 liens par page.

Migration `20261231000001_lecture_listes.sql` : mêmes droits de lecture sur `selections`, `scores` et `achievements`, mais « admin ? » et « révélé ? » sont vérifiés une fois par requête au lieu d'une fois par ligne. Test : `tests/db/lecture-listes.test.ts`.

## Barème : il se change par migration SQL

Le barème est une donnée de saison (`rule_sets`, `age_brackets`, `modifiers`, `selection_criteria`, `special_events`). La saison 2027 suit la feuille « Grand Bingo de la Mort 2027 », **en brouillon**. Il n'y a pas d'écran Barème dans l'appli : chaque changement est une nouvelle migration dans `supabase/migrations` (des `update` sur ces tables), poussée dans git puis appliquée à Supabase. Le moteur de calcul n'est pas touché.

La page « Règles du jeu » et le bouton « Règles » de Ma liste affichent les mêmes règles expliquées (`src/components/game-rules.tsx`). Noms, points et seuils viennent du barème ; l'ordre des sections et les phrases d'explication sont dans `src/lib/explications.ts`. Un bonus de sélection ajouté par migration s'y affiche sous « Autres » tant qu'il n'est pas rangé.

Ce que la feuille ne dit pas, et le choix fait dans le moteur :

| Point | Choix |
|---|---|
| Combinaison des multiplicateurs | Multiplier (réglable) |
| Pas naturel + Déloyal | Seul le plus favorable compte |
| L'évidence même | ×0,6 à partir de 2 listes (décidé par Rémy le 26 déc., avant : ×0,5), migration `20261226000001_evidence_06.sql` |
| L'évidence même + Normie | Ne se cumulent pas : à partir de 10 listes, Normie (×0,3) remplace L'évidence même (décidé par Rémy le 20 déc., avant : cumul ×0,15) |
| Jeand'O | Annule les points de mort ; les bonus Bernadette, Crève et événements spéciaux restent |
| Jeand'O secret | Visible seulement dans « Mes jokers » de son auteur. Au décès confirmé : notification à la victime, ¿ sur son carton, page du décès et export |
| Jeand'O et Complicité | Le Jeand'O n'ouvre qu'après la clôture des Complicités |
| Crève, salaud.e ! sur un Précoce | Gagné (+10), même si le décès ne rapporte rien. Demandé par Rémy le 1er janv. 2027 pour Jean Jean |
| Bernadette et Crève, salaud.e ! | Sur sa propre liste (confirmé par Rémy le 17 déc.), jusqu'au 10 janvier avec la Complicité (premiers jokers, décidé par Rémy le 19 déc.) |
| Bernadette réussi | Les 101 points s'ajoutent aux points de mort (confirmé par Rémy le 17 déc.) |
| Cheh | Toujours décidé par le vote des joueurs (plus de la moitié de oui, 24 h). L'admin choisit si un vote a lieu : case « Lancer le vote Cheh » à la saisie du décès, modifiable après coup (décocher annule le vote). Vote gagné : ×2 pour les joueurs qui ont le candidat, +1 pour tous les autres. Décidé par Rémy le 17 déc., migrations `20261217000004`, `20261217000005` et `20261217000007` |
| Zombie | Décès daté d'avant le début de la saison : -1, aucun point de mort. Sauf Précoce (décès enregistré après la validation de la liste) : aucun malus |
| Reboot (−5 points) | Joueur qui avait une liste validée et a recréé un compte pour corriger ses erreurs. Case « Reboot » sur « Valider une liste », aussi disponible une fois la liste validée (classement recalculé aussitôt). Se retire après le plafond des points de sélection. Demandé par Rémy le 23 déc., migration `20261223000001_reboot.sql` |
| Liste en retard (−2 points) | Liste soumise après la clôture (31 décembre à 23h59) et avant la révélation (1er janvier à 18h). Posé tout seul par la base à la soumission (`mark_late_list`), case décochable par un admin sur « Valider une liste ». Une liste rendue à temps, refusée puis corrigée n'en a pas. Se retire après le plafond, cumulable avec Reboot. Décidé par Rémy le 1er janv. 2027, migration `20270101000001_listes_en_retard.sql` |
| En famille | L'admin choisit le décès du proche ; seuls les joueurs qui ont les deux touchent le bonus |
| Événements spéciaux, ex æquo | Tous gagnent ; au Trick or treat, le leader perd 5 points une seule fois |
| Lanterne rouge | Classement arrêté au 24 décembre inclus |
| Quine (10 points) | Chaque ligne horizontale complète du carton (cases 1-4, 5-8…), donc 50 points au maximum, le jour du décès qui la complète. Même définition que le succès Quine : un candidat mort avant la saison occupe sa case, mais il faut un décès de la saison dans la ligne. Rattachée à ce décès (page du décès, Jackpot) ; un Jeand'O ne l'annule pas. Décidé par Rémy le 21 déc., migration `20261222000001_quine.sql` |
| Goal-average | À égalité, le joueur qui a perdu le moins de points passe devant |

Les événements datés (31 octobre, 25 décembre, fin de partie), la fermeture des votes Cheh et un changement de barème déclenchent un recalcul à la première visite d'un admin (`AutoRecalc`).

« Additionner » suit une hypothèse provisoire (chaque multiplicateur ajoute son écart à 1 : ×3 et ×5 donnent ×7). Elle est isolée dans `combine()` (`src/lib/scoring/engine.ts`) et se change en une ligne quand la règle sera tranchée.

Un barème **activé** est verrouillé par la base. Plus aucun écran ne l'active : celui de 2027 reste en brouillon, donc modifiable par migration. (`copy_rule_set()` et `activate_rule_set()` existent toujours, mais exigent une session admin.) Chaque recalcul est archivé (`score_runs`) : l'historique n'est jamais écrasé.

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
src/components/        ciel de nuit, logo, carton, menu (latéral en desktop, barre du haut + ☰ en mobile), barème
tests/db/              tests de la base
```
