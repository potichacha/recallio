package com.recallio.live.infrastructure;

import com.recallio.live.domain.JoinAttemptRepository;
import com.recallio.live.domain.JoinAttempts;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Les codes de partie ratés, dans la mémoire de l'instance, comme les parties qu'ils protègent (ADR 0080). Une fenêtre
 * finie est oubliée au prochain essai raté de n'importe quel compte : la table ne grossit pas sans fin.
 */
@ApplicationScoped
public class InMemoryJoinAttemptRepository implements JoinAttemptRepository {

    private final Map<UUID, JoinAttempts> attempts = new ConcurrentHashMap<>();

    @Override
    public boolean isBlocked(UUID userId, Instant now) {
        JoinAttempts current = attempts.get(userId);
        return current != null && current.isBlockedAt(now);
    }

    @Override
    public void recordFailure(UUID userId, Instant now) {
        attempts.values().removeIf(window -> window.isOverAt(now));
        attempts.merge(userId, JoinAttempts.first(now), (current, _) -> current.afterFailureAt(now));
    }
}
