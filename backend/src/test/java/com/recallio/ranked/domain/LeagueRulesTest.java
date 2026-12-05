package com.recallio.ranked.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.recallio.ranked.domain.LeagueChange.Movement;
import com.recallio.ranked.domain.Rank.Tier;
import com.recallio.ranked.domain.glicko.Glicko2.Game;
import com.recallio.ranked.domain.glicko.Rating;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Les points de ligue (ADR 0083) : ce que vaut un duel selon l'écart entre la cote et le rang affiché, la promotion et
 * son surplus, la protection, la rétrogradation, Maître, le placement et la saison.
 */
class LeagueRulesTest {

    private static final Instant NOW = Instant.parse("2026-12-03T10:00:00Z");
    private static final Rank GOLD_3 = new Rank(Tier.GOLD, 3);
    private static final Rank GOLD_1 = new Rank(Tier.GOLD, 1);

    /** Une cote au milieu d'Or III (de 1550 à 1600) : elle vaut Or III, 43 points. */
    private static final double GOLD_3_RATING = 1571.5;

    @Test
    void shouldNumberTheRanksFromBronzeFourToMaster() {
        assertThat(new Rank(Tier.BRONZE, 4).step()).isZero();
        assertThat(new Rank(Tier.GOLD, 4).step()).isEqualTo(8);
        assertThat(new Rank(Tier.DIAMOND, 1).step()).isEqualTo(19);
        assertThat(new Rank(Tier.MASTER, 0).step()).isEqualTo(Rank.MASTER_STEP);
        for (int step = 0; step < Rank.STEPS; step++) {
            assertThat(Rank.ofStep(step).step()).isEqualTo(step);
        }
        assertThat(Rank.ofStep(11)).isEqualTo(GOLD_1);
        assertThatThrownBy(() -> Rank.ofStep(Rank.STEPS)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldPlaceARatingOnItsRankWithThePointsOfItsProgressInTheDivision() {
        assertThat(League.placed(1500)).isEqualTo(new League(new Rank(Tier.GOLD, 4), 0, 0));
        assertThat(League.placed(GOLD_3_RATING)).isEqualTo(new League(GOLD_3, 43, 0));
        assertThat(League.placed(1599.99)).isEqualTo(new League(GOLD_3, 99, 0));
        // Sous Bronze IV, zéro point ; en Maître, deux points par point de cote, sans plafond.
        assertThat(League.placed(900)).isEqualTo(new League(new Rank(Tier.BRONZE, 4), 0, 0));
        assertThat(League.placed(2100)).isEqualTo(new League(new Rank(Tier.MASTER, 0), 0, 0));
        assertThat(League.placed(2306)).isEqualTo(new League(new Rank(Tier.MASTER, 0), 412, 0));
    }

    @Test
    void shouldGiveAndTakeTheBasePointsWhenTheRatingMatchesTheDisplayedRank() {
        League league = new League(GOLD_3, 43, 0);

        assertThat(league.gain(GOLD_3_RATING)).isEqualTo(League.BASE_POINTS);
        assertThat(league.loss(GOLD_3_RATING)).isEqualTo(League.BASE_POINTS);
        assertThat(league.after(Game.WIN, GOLD_3_RATING)).isEqualTo(new League(GOLD_3, 63, 0));
        assertThat(league.after(Game.LOSS, GOLD_3_RATING)).isEqualTo(new League(GOLD_3, 23, 0));
    }

    @Test
    void shouldClimbFasterAndFallSlowerWhenTheRatingIsAboveTheDisplayedRank() {
        League league = new League(GOLD_3, 64, 0);

        // Une cote de 1587 vaut Or III, 74 points : 10 points d'avance, donc 2 points de plus.
        assertThat(league.gain(1587)).isEqualTo(22);
        assertThat(league.loss(1587)).isEqualTo(18);
        // Une cote de 1660 vaut Or I, 20 points : 156 points d'avance, le gain est plafonné, la perte au plancher.
        assertThat(league.gain(1660)).isEqualTo(League.MAX_GAIN);
        assertThat(league.loss(1660)).isEqualTo(League.MIN_LOSS);
    }

    @Test
    void shouldClimbSlowerAndFallFasterWhenTheRatingIsBelowTheDisplayedRank() {
        League league = new League(GOLD_1, 50, 0);

        // Une cote de 1670 vaut Or I, 40 points : 10 points de retard, donc 2 points de moins.
        assertThat(league.gain(1670)).isEqualTo(18);
        assertThat(league.loss(1670)).isEqualTo(22);
        // Une cote de 1560 vaut Or III, 20 points : 230 points de retard, le gain au plancher, la perte plafonnée.
        assertThat(league.gain(1560)).isEqualTo(League.MIN_GAIN);
        assertThat(league.loss(1560)).isEqualTo(League.MAX_LOSS);
    }

    @Test
    void shouldNeverGiveOrTakeLessThanTheMinimumNorMoreThanTheMaximum() {
        League league = new League(GOLD_3, 50, 0);
        for (double rating = 800; rating <= 2600; rating += 7) {
            assertThat(league.gain(rating)).isBetween(League.MIN_GAIN, League.MAX_GAIN);
            assertThat(league.loss(rating)).isBetween(League.MIN_LOSS, League.MAX_LOSS);
        }
    }

    @Test
    void shouldLeaveThePointsUntouchedOnADraw() {
        assertThat(new League(GOLD_3, 43, 0).after(Game.DRAW, 1700)).isEqualTo(new League(GOLD_3, 43, 0));
        // Une égalité compte parmi les duels protégés.
        assertThat(new League(GOLD_3, 43, 2).after(Game.DRAW, 1700)).isEqualTo(new League(GOLD_3, 43, 1));
    }

    @Test
    void shouldPromoteAtAHundredPointsCarryTheSurplusAndProtectTheNewRank() {
        League league = new League(GOLD_1, 92, 0);

        // Une cote de 1696 vaut Or I, 92 points : aucun écart, la victoire donne 20 points, dont 12 de surplus.
        League promoted = league.after(Game.WIN, 1696);

        assertThat(promoted).isEqualTo(new League(new Rank(Tier.PLATINUM, 4), 12, League.PROTECTED_DUELS));
        assertThat(promoted.ladderPoints() - league.ladderPoints()).isEqualTo(20);
        assertThat(promoted.pointsToPromotion()).contains(88);
        assertThat(promoted.nextRank()).contains(new Rank(Tier.PLATINUM, 3));
    }

    @Test
    void shouldNotDemoteDuringTheThreeProtectedDuelsThenDemoteAtZeroPoints() {
        Rank platinum4 = new Rank(Tier.PLATINUM, 4);
        League league = new League(platinum4, 12, League.PROTECTED_DUELS);
        double rating = 1705;

        League first = league.after(Game.LOSS, rating);
        League second = first.after(Game.LOSS, rating);
        League third = second.after(Game.LOSS, rating);

        // Les points ne descendent pas sous zéro, et le rang tient, quoi qu'il arrive.
        assertThat(first).isEqualTo(new League(platinum4, 0, 2));
        assertThat(second).isEqualTo(new League(platinum4, 0, 1));
        assertThat(third).isEqualTo(new League(platinum4, 0, 0));
        // La protection est finie : à zéro point, une défaite fait redescendre, à 75 points.
        assertThat(third.after(Game.LOSS, rating)).isEqualTo(new League(GOLD_1, League.DEMOTION_POINTS, 0));
    }

    @Test
    void shouldStopAtZeroBeforeDemotingAndNeverDemoteBelowBronzeFour() {
        League league = new League(GOLD_3, 8, 0);

        // Une défaite qui coûte plus que ce qui reste s'arrête à zéro : il faut une seconde défaite pour descendre.
        League atZero = league.after(Game.LOSS, GOLD_3_RATING);
        assertThat(atZero).isEqualTo(new League(GOLD_3, 0, 0));
        assertThat(atZero.after(Game.LOSS, GOLD_3_RATING))
                .isEqualTo(new League(new Rank(Tier.GOLD, 4), League.DEMOTION_POINTS, 0));

        League bottom = new League(Rank.ofStep(0), 0, 0);
        assertThat(bottom.after(Game.LOSS, 900)).isEqualTo(bottom);
    }

    @Test
    void shouldRenewTheProtectionAtEachPromotionAndSpendItOnWinsToo() {
        League league = new League(GOLD_3, 95, 2);

        League promoted = league.after(Game.WIN, 1650);
        assertThat(promoted.rank()).isEqualTo(new Rank(Tier.GOLD, 2));
        assertThat(promoted.shieldDuels()).isEqualTo(League.PROTECTED_DUELS);
        assertThat(promoted.after(Game.WIN, 1650).shieldDuels()).isEqualTo(League.PROTECTED_DUELS - 1);
    }

    @Test
    void shouldLetMasterPointsGrowWithoutACeilingAndDemoteAMasterAtZero() {
        Rank master = new Rank(Tier.MASTER, 0);
        Rank diamond1 = new Rank(Tier.DIAMOND, 1);

        // Diamant I, 95 points, une cote de Maître : la victoire fait passer Maître, avec son surplus.
        League entered = new League(diamond1, 95, 0).after(Game.WIN, 2120);
        assertThat(entered.rank()).isEqualTo(master);
        assertThat(entered.points()).isEqualTo(95 + 29 - League.DIVISION_POINTS);
        assertThat(entered.shieldDuels()).isEqualTo(League.PROTECTED_DUELS);

        League high = new League(master, 390, 0).after(Game.WIN, 2295);
        assertThat(high).isEqualTo(new League(master, 410, 0));
        assertThat(high.pointsToPromotion()).isEmpty();
        assertThat(high.nextRank()).isEmpty();

        assertThat(new League(master, 0, 0).after(Game.LOSS, 2100))
                .isEqualTo(new League(diamond1, League.DEMOTION_POINTS, 0));
        assertThatThrownBy(() -> new League(diamond1, League.DIVISION_POINTS, 0))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldFixTheRankAndThePointsFromTheRatingWhenThePlacementEnds() {
        Standing standing = Standing.start(UUID.randomUUID(), "go", Season.of(NOW));
        for (int duel = 0; duel < Standing.PLACEMENT_DUELS - 1; duel++) {
            Standing next = standing.after(new Rating(1600, 200, 0.06), Game.WIN);
            assertThat(LeagueChange.between(standing, next).movement()).isEqualTo(Movement.PLACEMENT);
            standing = next;
        }
        assertThat(standing.league()).isNull();

        Standing placed = standing.after(new Rating(1630, 150, 0.06), Game.WIN);

        // 1630 vaut Or II, 60 points, sans protection : le placement n'est pas une promotion.
        assertThat(placed.league()).isEqualTo(new League(new Rank(Tier.GOLD, 2), 60, 0));
        assertThat(placed.peakRank()).isEqualTo(new Rank(Tier.GOLD, 2));
        LeagueChange change = LeagueChange.between(standing, placed);
        assertThat(change.movement()).isEqualTo(Movement.PLACED);
        assertThat(change.before()).isNull();
        assertThat(change.delta()).isZero();
        assertThat(change.seasonBest()).isFalse();
    }

    @Test
    void shouldRecordWhatADuelChangedAndKeepTheBestRankOfTheSeason() {
        UUID user = UUID.randomUUID();
        Standing standing = new Standing(
                user,
                "go",
                Season.of(NOW),
                new Rating(1696, 80, 0.06),
                9,
                6,
                3,
                0,
                1696.0,
                new League(GOLD_1, 92, 0),
                GOLD_1);

        Standing promoted = standing.after(new Rating(1696, 80, 0.06), Game.WIN);
        LeagueChange promotion = LeagueChange.between(standing, promoted);
        assertThat(promotion.movement()).isEqualTo(Movement.PROMOTION);
        assertThat(promotion.delta()).isEqualTo(20);
        assertThat(promotion.seasonBest()).isTrue();
        assertThat(promoted.peakRank()).isEqualTo(new Rank(Tier.PLATINUM, 4));
        assertThat(promoted.peakTier()).contains(Tier.PLATINUM);

        Standing protectedRank = promoted;
        for (int duel = 0; duel < League.PROTECTED_DUELS; duel++) {
            Standing next = protectedRank.after(new Rating(1696, 80, 0.06), Game.LOSS);
            assertThat(LeagueChange.between(protectedRank, next).movement()).isEqualTo(Movement.NONE);
            protectedRank = next;
        }
        Standing demoted = protectedRank.after(new Rating(1696, 80, 0.06), Game.LOSS);
        LeagueChange demotion = LeagueChange.between(protectedRank, demoted);
        assertThat(demoted.league()).isEqualTo(new League(GOLD_1, League.DEMOTION_POINTS, 0));
        assertThat(demotion.movement()).isEqualTo(Movement.DEMOTION);
        assertThat(demotion.delta()).isEqualTo(League.DEMOTION_POINTS - League.DIVISION_POINTS);
        // Le meilleur rang de la saison reste : c'est lui que l'insigne gardera.
        assertThat(demoted.peakRank()).isEqualTo(new Rank(Tier.PLATINUM, 4));
        assertThat(demotion.seasonBest()).isFalse();
    }

    @Test
    void shouldHideTheRankAndThePointsAgainWhenANewSeasonStarts() {
        Standing standing = new Standing(
                UUID.randomUUID(),
                "go",
                Season.of(NOW),
                new Rating(1900, 60, 0.06),
                30,
                20,
                10,
                0,
                1950.0,
                new League(new Rank(Tier.PLATINUM, 1), 40, 1),
                new Rank(Tier.DIAMOND, 4));

        Standing next = standing.inSeason(new Season(2027, 1));

        assertThat(next.isPlacing()).isTrue();
        assertThat(next.league()).isNull();
        assertThat(next.rank()).isEmpty();
        assertThat(next.peakRank()).isNull();
        // La cote, elle, se rapproche de 1500 de moitié : la fin du placement en tirera le nouveau rang.
        assertThat(next.rating().rating()).isEqualTo(1700);
        assertThat(standing.peakTier()).contains(Tier.DIAMOND);
    }

    @Test
    void shouldDeriveTheRankOfAStandingWrittenBeforeLeaguePointsFromItsRating() {
        Standing legacy = new Standing(
                UUID.randomUUID(), "go", Season.of(NOW), new Rating(1571.5, 70, 0.06), 12, 7, 5, 0, 1660.0, null, null);

        assertThat(legacy.league()).isEqualTo(new League(GOLD_3, 43, 0));
        assertThat(legacy.peakRank()).isEqualTo(GOLD_1);
    }
}
