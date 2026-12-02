package com.recallio.friend.domain;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * Le lien d'invitation d'un compte (ADR 0081) : un seul à la fois, que plusieurs personnes peuvent ouvrir jusqu'à son
 * expiration. En créer un autre le remplace ; le révoquer l'efface.
 */
public record FriendInvitation(UUID inviterId, Instant createdAt, Instant expiresAt) {

    /** Comme le lien d'un groupe (ADR 0016) : le temps de l'envoyer et qu'il soit ouvert, pas celui de traîner. */
    public static final Duration VALIDITY = Duration.ofDays(7);

    public static FriendInvitation create(UUID inviterId, Instant now) {
        return new FriendInvitation(inviterId, now, now.plus(VALIDITY));
    }

    public boolean isActiveAt(Instant now) {
        return now.isBefore(expiresAt);
    }
}
