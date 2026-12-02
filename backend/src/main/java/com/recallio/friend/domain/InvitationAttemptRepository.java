package com.recallio.friend.domain;

import java.time.Instant;
import java.util.UUID;

/** Les essais ratés de chaque compte (ADR 0081). */
public interface InvitationAttemptRepository {

    /** Vrai si le compte a épuisé ses essais de la fenêtre en cours. */
    boolean isBlocked(UUID userId, Instant now);

    /** Compte un essai raté de plus. */
    void recordFailure(UUID userId, Instant now);
}
