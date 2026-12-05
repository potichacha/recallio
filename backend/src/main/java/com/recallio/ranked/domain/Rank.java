package com.recallio.ranked.domain;

/**
 * Un rang du classé (ADR 0046) : Bronze, Argent, Or, Platine, Diamant, chacun en quatre divisions, de IV (la plus basse)
 * à I, puis Maître. Une cote cachée a son rang ({@link #of}) : Bronze sous 1300, puis une tranche de 200 points par
 * rang, Maître à partir de 2100, 50 points par division. Le rang affiché d'un joueur, lui, avance par points de ligue
 * (ADR 0083) : les rangs forment une échelle de {@value #STEPS} échelons, de Bronze IV (0) à Maître.
 *
 * @param division de 4 à 1 ; 0 pour Maître, qui n'en a pas
 */
public record Rank(Tier tier, int division) {

    static final double BRONZE_CEILING = 1300;
    static final double TIER_WIDTH = 200;
    static final double DIVISION_WIDTH = 50;
    static final double MASTER_FLOOR = 2100;
    static final int DIVISIONS = 4;

    /** Le bas de Bronze IV : en dessous, une cote reste à cet échelon. */
    static final double LADDER_FLOOR = BRONZE_CEILING - DIVISIONS * DIVISION_WIDTH;

    /** L'échelon de Maître, le dernier. */
    public static final int MASTER_STEP = (Tier.values().length - 1) * DIVISIONS;

    /** Le nombre d'échelons, de Bronze IV à Maître. */
    public static final int STEPS = MASTER_STEP + 1;

    public enum Tier {
        BRONZE,
        SILVER,
        GOLD,
        PLATINUM,
        DIAMOND,
        MASTER
    }

    public static Rank of(double rating) {
        if (rating >= MASTER_FLOOR) {
            return new Rank(Tier.MASTER, 0);
        }
        int tier = rating < BRONZE_CEILING ? 0 : 1 + (int) ((rating - BRONZE_CEILING) / TIER_WIDTH);
        // Bronze couvre toutes les cotes sous 1300 ; ses divisions vont de 1100 à 1300, IV en dessous.
        double floor = BRONZE_CEILING + (tier - 1) * TIER_WIDTH;
        int step = Math.clamp((long) Math.floor((rating - floor) / DIVISION_WIDTH), 0, DIVISIONS - 1);
        return new Rank(Tier.values()[tier], DIVISIONS - step);
    }

    /** Le rang d'un échelon : 0 pour Bronze IV, {@value #MASTER_STEP} pour Maître. */
    public static Rank ofStep(int step) {
        if (step < 0 || step > MASTER_STEP) {
            throw new IllegalArgumentException("Un échelon va de 0 à " + MASTER_STEP + " : " + step);
        }
        if (step == MASTER_STEP) {
            return new Rank(Tier.MASTER, 0);
        }
        return new Rank(Tier.values()[step / DIVISIONS], DIVISIONS - step % DIVISIONS);
    }

    /** L'échelon de ce rang, de 0 (Bronze IV) à {@value #MASTER_STEP} (Maître). */
    public int step() {
        return tier == Tier.MASTER ? MASTER_STEP : tier.ordinal() * DIVISIONS + DIVISIONS - division;
    }

    public boolean isMaster() {
        return tier == Tier.MASTER;
    }

    /** Le bas de ce rang, en cote : là où {@link #of} commence à le rendre. */
    double ratingFloor() {
        return LADDER_FLOOR + step() * DIVISION_WIDTH;
    }

    /** Vrai si ce rang est au-dessus de l'autre : un rang plus haut, ou une meilleure division du même rang. */
    public boolean isAbove(Rank other) {
        if (tier != other.tier) {
            return tier.compareTo(other.tier) > 0;
        }
        return division < other.division;
    }
}
