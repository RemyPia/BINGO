-- Règles 2027, étape 1 sur 2 : nouveaux types (joker « Crève, salaud.e ! », points d'événement spécial).
-- À exécuter seul, avant 20261216000003 : Postgres refuse d'utiliser une valeur d'enum dans la requête qui la crée.
alter type public.joker_type add value if not exists 'creve';
alter type public.score_kind add value if not exists 'special';
