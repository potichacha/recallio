package com.recallio.ranked.domain;

import org.jspecify.annotations.Nullable;

/**
 * Ce qu'un duel a changé à la place affichée d'un joueur (ADR 0083), gardé avec le duel pour que l'historique se
 * relise.
 *
 * @param before sa place avant le duel ; absente pendant le placement, et au duel qui le termine
 * @param after sa place après ; absente tant que le placement dure
 * @param delta la variation sur l'échelle, en points de ligue : le gain d'une victoire, même quand elle fait monter ;
 *     zéro pendant le placement
 * @param seasonBest vrai si ce duel a porté le joueur à son meilleur rang de la saison
 */
public record LeagueChange(
        Movement movement,
        @Nullable Position before,
        @Nullable Position after,
        int delta,
        boolean seasonBest) {

    public enum Movement {
        /** Un duel de placement : le rang reste caché. */
        PLACEMENT,
        /** Le dernier duel de placement : le rang et les points de départ sont fixés. */
        PLACED,
        /** Les points bougent, le rang reste. */
        NONE,
        PROMOTION,
        DEMOTION
    }

    /**
     * Une place sur l'échelle, à un instant.
     *
     * @param shieldDuels les duels encore protégés à cet instant
     */
    public record Position(Rank rank, int points, int shieldDuels) {

        /** La même place, comme {@link League} : pour ses points avant la promotion et son rang suivant. */
        public League league() {
            return new League(rank, points, shieldDuels);
        }

        static Position of(League league) {
            return new Position(league.rank(), league.points(), league.shieldDuels());
        }
    }

    /** Ce qui sépare la place d'un joueur avant un duel de sa place après. */
    public static LeagueChange between(Standing before, Standing after) {
        League was = before.league();
        League is = after.league();
        if (is == null) {
            return new LeagueChange(Movement.PLACEMENT, null, null, 0, false);
        }
        if (was == null) {
            return new LeagueChange(Movement.PLACED, null, Position.of(is), 0, false);
        }
        Rank best = before.peakRank();
        boolean seasonBest = best != null && is.rank().isAbove(best);
        return new LeagueChange(
                movement(was.rank(), is.rank()),
                Position.of(was),
                Position.of(is),
                is.ladderPoints() - was.ladderPoints(),
                seasonBest);
    }

    private static Movement movement(Rank was, Rank is) {
        if (is.isAbove(was)) {
            return Movement.PROMOTION;
        }
        return was.isAbove(is) ? Movement.DEMOTION : Movement.NONE;
    }
}
