package com.recallio.ranked.domain;

import com.recallio.ranked.domain.glicko.Glicko2.Game;
import java.util.Optional;

/**
 * La place affichée d'un joueur dans le classé d'un sujet (ADR 0083) : son rang, ses points de ligue dans ce rang, et
 * les duels pendant lesquels ce rang est encore protégé. La cote Glicko-2 reste cachée (ADR 0046) ; les points de ligue
 * la suivent : chaque duel en donne ou en retire d'autant plus que la cote s'écarte du rang affiché.
 *
 * @param points de 0 à 99 dans une division ; sans plafond en Maître
 * @param shieldDuels les duels à venir pendant lesquels une défaite ne fait pas redescendre : de 0 à
 *     {@value #PROTECTED_DUELS}
 */
public record League(Rank rank, int points, int shieldDuels) {

    /** Les points d'une division : à ce total, on monte. */
    public static final int DIVISION_POINTS = 100;

    /** Ce que vaut un duel quand le rang affiché est celui de la cote. */
    static final int BASE_POINTS = 20;

    /** Un point de plus, ou de moins, par tranche de cinq points d'écart entre la cote et le rang affiché. */
    static final int GAP_PER_POINT = 5;

    static final int MIN_GAIN = 10;
    static final int MAX_GAIN = 40;
    static final int MIN_LOSS = 10;
    static final int MAX_LOSS = 30;

    /** Les duels protégés après une promotion. */
    public static final int PROTECTED_DUELS = 3;

    /** Les points avec lesquels on arrive dans la division du dessous. */
    static final int DEMOTION_POINTS = 75;

    /** Les points de ligue que vaut un point de cote : une division fait 50 points de cote et 100 points de ligue. */
    private static final double POINTS_PER_RATING_POINT = DIVISION_POINTS / Rank.DIVISION_WIDTH;

    public League {
        if (points < 0 || (!rank.isMaster() && points >= DIVISION_POINTS)) {
            throw new IllegalArgumentException("Des points de ligue hors de leur division : " + points);
        }
        if (shieldDuels < 0 || shieldDuels > PROTECTED_DUELS) {
            throw new IllegalArgumentException("Une protection va de 0 à " + PROTECTED_DUELS + " : " + shieldDuels);
        }
    }

    /**
     * La place que vaut une cote : celle que donne la fin du placement, et celle vers laquelle les points de ligue
     * tirent ensuite. Sous Bronze IV, zéro point ; en Maître, deux points par point de cote au-dessus de 2100.
     */
    public static League placed(double rating) {
        Rank rank = Rank.of(rating);
        int points = (int) Math.floor(Math.max(0, rating - rank.ratingFloor()) * POINTS_PER_RATING_POINT);
        return new League(rank, rank.isMaster() ? points : Math.min(points, DIVISION_POINTS - 1), 0);
    }

    /** La hauteur sur l'échelle, tous rangs confondus : cent points par échelon, plus les points du rang. */
    public int ladderPoints() {
        return rank.step() * DIVISION_POINTS + points;
    }

    /** Les points qui manquent pour monter ; rien en Maître, qui n'a pas de rang au-dessus. */
    public Optional<Integer> pointsToPromotion() {
        return rank.isMaster() ? Optional.empty() : Optional.of(DIVISION_POINTS - points);
    }

    /** Le rang du dessus ; aucun en Maître. */
    public Optional<Rank> nextRank() {
        return rank.isMaster() ? Optional.empty() : Optional.of(Rank.ofStep(rank.step() + 1));
    }

    public boolean isProtected() {
        return shieldDuels > 0;
    }

    /**
     * La place après un duel.
     *
     * @param score celui du joueur : {@link Game#WIN}, {@link Game#DRAW} ou {@link Game#LOSS}
     * @param ratingAfter sa cote après ce duel : c'est son écart avec le rang affiché qui règle les points
     */
    public League after(double score, double ratingAfter) {
        int shield = Math.max(0, shieldDuels - 1);
        if (score == Game.WIN) {
            return won(gain(ratingAfter), shield);
        }
        if (score == Game.LOSS) {
            return lost(loss(ratingAfter), shield);
        }
        // Une égalité ne donne ni ne retire rien ; elle compte parmi les duels protégés.
        return new League(rank, points, shield);
    }

    /** Les points d'une victoire : plus quand la cote est au-dessus du rang affiché, moins quand elle est dessous. */
    int gain(double ratingAfter) {
        return Math.clamp(BASE_POINTS + adjustment(ratingAfter), MIN_GAIN, MAX_GAIN);
    }

    /** Les points d'une défaite : moins quand la cote est au-dessus du rang affiché, plus quand elle est dessous. */
    int loss(double ratingAfter) {
        return Math.clamp(BASE_POINTS - adjustment(ratingAfter), MIN_LOSS, MAX_LOSS);
    }

    private long adjustment(double ratingAfter) {
        int gap = placed(ratingAfter).ladderPoints() - ladderPoints();
        return Math.round((double) gap / GAP_PER_POINT);
    }

    private League won(int gain, int shield) {
        int total = points + gain;
        if (rank.isMaster() || total < DIVISION_POINTS) {
            return new League(rank, total, shield);
        }
        // Le surplus est reporté : aucun point gagné n'est perdu.
        return new League(Rank.ofStep(rank.step() + 1), total - DIVISION_POINTS, PROTECTED_DUELS);
    }

    private League lost(int loss, int shield) {
        boolean demoted = points == 0 && !isProtected() && rank.step() > 0;
        if (demoted) {
            return new League(Rank.ofStep(rank.step() - 1), DEMOTION_POINTS, 0);
        }
        return new League(rank, Math.max(0, points - loss), shield);
    }
}
