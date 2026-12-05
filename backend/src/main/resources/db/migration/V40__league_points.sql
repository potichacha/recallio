-- Le classé à points de ligue (ADR 0083). La cote Glicko-2 reste cachée et inchangée (ADR 0046) ; le rang affiché
-- devient une place sur une échelle de 21 échelons, de Bronze IV (0) à Maître (20), avec des points de ligue :
-- de 0 à 99 dans une division, sans plafond en Maître. Tout s'ajoute, rien n'est retiré : le code d'avant continue de
-- lire et d'écrire ses colonnes.

-- La place affichée d'un joueur ; absente (NULL) pendant le placement.
ALTER TABLE ranked_standing
    ADD COLUMN league_step       smallint CHECK (league_step BETWEEN 0 AND 20),
    ADD COLUMN league_points     integer  CHECK (league_points >= 0),
    -- Les duels à venir pendant lesquels une défaite ne fait pas redescendre, après une promotion.
    ADD COLUMN league_shield     smallint NOT NULL DEFAULT 0 CHECK (league_shield BETWEEN 0 AND 3),
    -- Le meilleur échelon de la saison : l'insigne de la saison en vient.
    ADD COLUMN peak_step         smallint CHECK (peak_step BETWEEN 0 AND 20),
    -- Quand le joueur est arrivé à cet échelon et à ces points : à égalité sur l'échelle, le premier arrivé est devant.
    ADD COLUMN league_reached_at timestamptz,
    ADD CONSTRAINT ranked_standing_league_complete
        CHECK ((league_step IS NULL) = (league_points IS NULL) AND (league_step IS NULL) = (league_reached_at IS NULL)),
    ADD CONSTRAINT ranked_standing_league_points_in_division
        CHECK (league_step = 20 OR league_points < 100);

-- Les comptes déjà classés : le rang qu'ils voyaient découlait de leur cote, ils le gardent, avec les points que vaut
-- leur avancée dans la division (50 points de cote font 100 points de ligue). Sans protection.
UPDATE ranked_standing
SET league_step = CASE
        WHEN rating >= 2100 THEN 20
        WHEN rating < 1100 THEN 0
        ELSE floor((rating - 1100) / 50)::int
    END,
    league_points = CASE
        WHEN rating >= 2100 THEN floor((rating - 2100) * 2)::int
        WHEN rating < 1100 THEN 0
        ELSE least(99, floor((rating - 1100 - floor((rating - 1100) / 50) * 50) * 2)::int)
    END,
    league_reached_at = updated_at
WHERE season_duels >= 5 AND league_step IS NULL;

-- Leur meilleur rang de la saison découlait de leur meilleure cote ; jamais sous leur rang actuel.
UPDATE ranked_standing
SET peak_step = greatest(league_step, CASE
        WHEN peak_rating IS NULL THEN league_step
        WHEN peak_rating >= 2100 THEN 20
        WHEN peak_rating < 1100 THEN 0
        ELSE floor((peak_rating - 1100) / 50)::int
    END)
WHERE league_step IS NOT NULL AND peak_step IS NULL;

-- L'échelle d'un sujet pour une saison : les joueurs classés, du meilleur au moins bon. Elle se lit dans cet index.
CREATE INDEX ranked_standing_ladder_idx
    ON ranked_standing (subject_slug, season, league_step DESC, league_points DESC, league_reached_at, user_id)
    WHERE league_step IS NOT NULL;

-- Ce qu'un duel a changé à la place de chaque joueur, gardé avec le duel pour que l'historique se relise. Tout est NULL
-- tant que le duel n'est pas réglé, et pour un duel réglé avant cette migration.
ALTER TABLE duel_player
    ADD COLUMN league_movement      text CHECK (league_movement IN ('PLACEMENT', 'PLACED', 'NONE', 'PROMOTION', 'DEMOTION')),
    ADD COLUMN league_step_before   smallint CHECK (league_step_before BETWEEN 0 AND 20),
    ADD COLUMN league_points_before integer  CHECK (league_points_before >= 0),
    ADD COLUMN league_shield_before smallint CHECK (league_shield_before BETWEEN 0 AND 3),
    ADD COLUMN league_step_after    smallint CHECK (league_step_after BETWEEN 0 AND 20),
    ADD COLUMN league_points_after  integer  CHECK (league_points_after >= 0),
    ADD COLUMN league_shield_after  smallint CHECK (league_shield_after BETWEEN 0 AND 3),
    -- La variation sur l'échelle, en points de ligue : celle que l'historique affiche.
    ADD COLUMN league_delta         integer,
    -- Vrai si ce duel a porté le joueur à son meilleur rang de la saison.
    ADD COLUMN league_season_best   boolean;
