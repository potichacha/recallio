package com.recallio.friend.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Les quêtes à deux (ADR 0081), et qui y est engagé : un compte n'en a qu'une par semaine. */
public interface DuoQuestRepository {

    void create(DuoQuest quest);

    /**
     * Engage le compte dans la quête, pour sa semaine.
     *
     * @return faux s'il est déjà engagé dans une quête de cette semaine : rien n'est alors écrit
     */
    boolean join(UUID questId, UUID userId, LocalDate weekStart);

    /** La quête, verrouillée : une acceptation et un abandon simultanés passent l'un après l'autre. */
    Optional<DuoQuest> lock(UUID questId);

    /** Les quêtes où le compte est engagé, dont la semaine commence à {@code since} ou après, la plus ancienne d'abord. */
    List<DuoQuest> engaged(UUID userId, LocalDate since);

    /** La quête acceptée et pas encore terminée où le compte est engagé pour cette semaine. */
    Optional<DuoQuest> running(UUID userId, LocalDate weekStart);

    /** Les quêtes proposées à ce compte et pas encore acceptées, dont la semaine commence à {@code since} ou après. */
    List<DuoQuest> proposedTo(UUID userId, LocalDate since);

    void accept(UUID questId, Instant acceptedAt);

    /**
     * Termine la quête, si elle ne l'est pas déjà.
     *
     * @return vrai si c'est cet appel qui l'a terminée : son XP ne s'attribue qu'une fois
     */
    boolean complete(UUID questId, Instant completedAt);

    /** Efface la quête : ses deux joueurs sont libres d'en commencer une autre. */
    void delete(UUID questId);
}
