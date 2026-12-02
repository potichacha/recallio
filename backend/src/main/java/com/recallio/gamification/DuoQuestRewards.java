package com.recallio.gamification;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/**
 * API publique du module gamification (ADR 0001, ADR 0081) : l'XP d'une quête à deux terminée. Le registre de l'XP
 * reste à ce module ; celui des amis dit seulement qui a terminé quoi.
 */
public interface DuoQuestRewards {

    /**
     * Attribue l'XP d'une quête à deux à l'un de ses deux joueurs. Une seule fois par compte et par semaine : un second
     * appel pour la même semaine ne rapporte rien, même pour une autre quête.
     *
     * @param weekStart le lundi de la semaine de la quête
     */
    void award(UUID userId, LocalDate weekStart, int xp, Instant completedAt);
}
