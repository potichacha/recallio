package com.recallio.ranked.domain;

import com.recallio.ranked.domain.Rank.Tier;
import com.recallio.ranked.domain.glicko.Glicko2.Game;
import com.recallio.ranked.domain.glicko.Rating;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * La place d'un joueur dans le classé d'un sujet, pour une saison (ADR 0046) : sa cote, cachée, et, placement fini, sa
 * place affichée, en rang et en points de ligue (ADR 0083).
 *
 * @param seasonDuels les duels joués cette saison : les {@value #PLACEMENT_DUELS} premiers sont le placement
 * @param peakRating la meilleure cote de la saison, placement fini ; {@code null} pendant le placement
 * @param league le rang affiché et ses points ; {@code null} pendant le placement
 * @param peakRank le meilleur rang affiché de la saison, sa récompense ; {@code null} pendant le placement
 */
public record Standing(
        UUID userId,
        String subjectSlug,
        Season season,
        Rating rating,
        int seasonDuels,
        int wins,
        int losses,
        int draws,
        @Nullable Double peakRating,
        @Nullable League league,
        @Nullable Rank peakRank) {

    public static final int PLACEMENT_DUELS = 5;

    public Standing {
        if (seasonDuels < PLACEMENT_DUELS) {
            league = null;
            peakRank = null;
        } else {
            // Une place classée écrite avant les points de ligue (ADR 0083) : son rang découle de sa cote, comme alors.
            if (league == null) {
                league = League.placed(rating.rating());
            }
            if (peakRank == null) {
                Rank reached = peakRating == null ? league.rank() : Rank.of(peakRating);
                peakRank = reached.isAbove(league.rank()) ? reached : league.rank();
            }
        }
    }

    public static Standing start(UUID userId, String subjectSlug, Season season) {
        return new Standing(userId, subjectSlug, season, Rating.START, 0, 0, 0, 0, null, null, null);
    }

    public boolean isPlacing() {
        return seasonDuels < PLACEMENT_DUELS;
    }

    /** Le rang affiché ; aucun pendant le placement. */
    public Optional<Rank> rank() {
        return Optional.ofNullable(league).map(League::rank);
    }

    /** Le meilleur rang de la saison, sa récompense ; aucun tant que le placement n'est pas fini. */
    public Optional<Tier> peakTier() {
        return Optional.ofNullable(peakRank).map(Rank::tier);
    }

    /**
     * La place au début de la saison donnée : la cote d'avant se rapproche de 1500, et le placement recommence. Le rang
     * et les points de ligue repartent avec lui : la fin du placement les fixera d'après la nouvelle cote.
     */
    public Standing inSeason(Season current) {
        if (season.equals(current)) {
            return this;
        }
        return new Standing(userId, subjectSlug, current, Season.softReset(rating), 0, 0, 0, 0, null, null, null);
    }

    /**
     * La place après un duel de la saison. Le dernier duel de placement fixe le rang et les points de départ d'après la
     * cote ; ensuite, chaque duel donne ou retire des points de ligue.
     *
     * @param score celui du joueur : {@link Game#WIN}, {@link Game#DRAW} ou {@link Game#LOSS}
     */
    public Standing after(Rating newRating, double score) {
        int duels = seasonDuels + 1;
        boolean placed = duels >= PLACEMENT_DUELS;
        Double peak = peakRating;
        Double newPeak =
                placed ? Double.valueOf(peak == null ? newRating.rating() : Math.max(peak, newRating.rating())) : null;
        League current = league;
        League newLeague = null;
        if (placed) {
            newLeague = current == null ? League.placed(newRating.rating()) : current.after(score, newRating.rating());
        }
        return new Standing(
                userId,
                subjectSlug,
                season,
                newRating,
                duels,
                wins + (score == Game.WIN ? 1 : 0),
                losses + (score == Game.LOSS ? 1 : 0),
                draws + (score == Game.DRAW ? 1 : 0),
                newPeak,
                newLeague,
                best(peakRank, newLeague));
    }

    private static @Nullable Rank best(@Nullable Rank best, @Nullable League league) {
        if (league == null) {
            return null;
        }
        return best == null || league.rank().isAbove(best) ? league.rank() : best;
    }
}
