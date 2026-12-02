package com.recallio.friend.domain;

/**
 * Ce qu'une quête à deux demande (ADR 0081) : un objectif de la semaine que deux amis atteignent ensemble, leurs deux
 * parts additionnées. Comme les quêtes de l'ADR 0040, aucune ne dépend de la vitesse. Stockées par leur nom : ne pas
 * renommer une valeur existante.
 */
public enum DuoQuestKind {
    /** Des leçons terminées : des notions validées dans le Tour pour la première fois. */
    LESSONS(12, 80),
    /** Des cartes révisées, quelle que soit la réponse. */
    REVIEWS(150, 80),
    /** Des jours tenus : sur les quatorze que deux amis ont dans une semaine. */
    HELD_DAYS(10, 100);

    private final int target;
    private final int xp;

    DuoQuestKind(int target, int xp) {
        this.target = target;
        this.xp = xp;
    }

    /** Ce que les deux amis doivent atteindre ensemble dans la semaine. */
    public int target() {
        return target;
    }

    /** L'XP que la quête rapporte à chacun des deux, une fois terminée. */
    public int xp() {
        return xp;
    }
}
