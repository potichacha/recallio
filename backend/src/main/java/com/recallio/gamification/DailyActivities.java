package com.recallio.gamification;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * API publique du module gamification (ADR 0001, ADR 0081) : l'activité quotidienne de plusieurs utilisateurs, pour la
 * série à deux, la quête à deux et la ligue de la semaine des amis. Un jour est celui de chacun, dans son fuseau, tel
 * qu'il a été enregistré.
 */
public interface DailyActivities {

    /**
     * Les jours actifs de chaque utilisateur entre {@code from} et {@code to} inclus, dans l'ordre. Un jour sans
     * révision est absent ; un utilisateur sans jour actif aussi.
     */
    Map<UUID, List<ActiveDay>> between(Collection<UUID> userIds, LocalDate from, LocalDate to);

    /**
     * @param cardsReviewed les cartes révisées ce jour-là
     * @param goalReached vrai si l'objectif du jour a été atteint : le jour est « tenu »
     */
    record ActiveDay(LocalDate day, int cardsReviewed, boolean goalReached) {}
}
