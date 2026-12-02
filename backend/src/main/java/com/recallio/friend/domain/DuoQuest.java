package com.recallio.friend.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Une quête à deux (ADR 0081) : l'un des deux amis la propose pour sa semaine en cours, l'autre l'accepte. Elle est
 * terminée quand leurs deux parts de la semaine atteignent l'objectif.
 *
 * @param weekStart le lundi de sa semaine, celle de celui qui l'a proposée
 * @param acceptedAt absente tant que l'ami ne l'a pas acceptée
 * @param completedAt absente tant que l'objectif n'est pas atteint
 */
public record DuoQuest(
        UUID id,
        UUID friendshipId,
        UUID proposerId,
        UUID partnerId,
        DuoQuestKind kind,
        LocalDate weekStart,
        Instant proposedAt,
        @Nullable Instant acceptedAt,
        @Nullable Instant completedAt) {

    public static DuoQuest propose(
            UUID id, Friendship friendship, DuoQuestKind kind, LocalDate proposerToday, Instant now) {
        return new DuoQuest(
                id,
                friendship.id(),
                friendship.userId(),
                friendship.friendId(),
                kind,
                FriendWeek.containing(proposerToday).monday(),
                now,
                null,
                null);
    }

    public FriendWeek week() {
        return new FriendWeek(weekStart);
    }

    public DuoQuestStatus status() {
        if (completedAt != null) {
            return DuoQuestStatus.COMPLETED;
        }
        return acceptedAt == null ? DuoQuestStatus.PROPOSED : DuoQuestStatus.ACTIVE;
    }

    public boolean involves(UUID userId) {
        return proposerId.equals(userId) || partnerId.equals(userId);
    }

    /** L'autre joueur de la quête. */
    public UUID otherThan(UUID userId) {
        return proposerId.equals(userId) ? partnerId : proposerId;
    }

    /**
     * Où en sont les deux amis.
     *
     * @param mine ma part de la semaine
     * @param friends celle de mon ami
     */
    public record Progress(int mine, int friends, int target) {

        /** Les deux parts additionnées, plafonnées à l'objectif. */
        public int total() {
            return Math.min(mine + friends, target);
        }

        public boolean reached() {
            return mine + friends >= target;
        }
    }
}
