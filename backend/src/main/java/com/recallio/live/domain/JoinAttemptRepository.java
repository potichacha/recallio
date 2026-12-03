package com.recallio.live.domain;

import java.time.Instant;
import java.util.UUID;

/**
 * Les codes de partie ratés de chaque compte (ADR 0080), et ceux des visiteurs sans compte, comptés ensemble (ADR 0082).
 * En mémoire, comme les parties (ADR 0021) : un redémarrage ferme toutes les salles, il n'y a alors plus rien à deviner.
 */
public interface JoinAttemptRepository {

    /** Vrai si le compte a épuisé ses essais ({@link JoinAttempts#isBlockedAt}). */
    boolean isBlocked(UUID userId, Instant now);

    /** Compte un essai raté de plus ({@link JoinAttempts#afterFailureAt}) ; deux essais simultanés comptent tous deux. */
    void recordFailure(UUID userId, Instant now);

    /**
     * Vrai si les visiteurs sans compte ont, ensemble, épuisé leurs essais
     * ({@link JoinAttempts#MAX_ANONYMOUS_FAILURES}) : aucune adresse n'est connue ici, la limite vaut pour tous.
     */
    boolean isAnonymousBlocked(Instant now);

    /** Compte un essai raté de plus sans compte ; deux essais simultanés comptent tous deux. */
    void recordAnonymousFailure(Instant now);
}
