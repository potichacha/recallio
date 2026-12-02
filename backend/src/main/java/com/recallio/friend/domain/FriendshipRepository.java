package com.recallio.friend.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Les amitiés (ADR 0081). */
public interface FriendshipRepository {

    /** Les amitiés de l'utilisateur, la plus ancienne d'abord : au plus {@link Friendship#MAX_FRIENDS}. */
    List<Friendship> of(UUID userId);

    /** Cette amitié, si c'est l'une des siennes. */
    Optional<Friendship> find(UUID userId, UUID friendshipId);

    /** L'amitié entre ces deux comptes, vue par le premier. */
    Optional<Friendship> between(UUID userId, UUID friendId);

    int count(UUID userId);

    /**
     * Crée l'amitié, pour les deux à la fois.
     *
     * @return faux si elle existait déjà : rien n'est alors créé
     */
    boolean create(UUID id, UUID userId, UUID friendId, Instant now);

    /** Retire l'amitié, pour les deux, avec leurs quêtes à deux. */
    void delete(UUID friendshipId);
}
