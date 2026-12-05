package com.recallio.user.domain;

import java.time.Instant;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** Les profils publics (ADR 0043), dans la table {@code public_profile}. */
public interface PublicProfileRepository {

    Optional<PublicProfileSettings> findByUser(UUID userId);

    Optional<PublicProfileSettings> findByHandle(PublicHandle handle);

    /** Parmi ces utilisateurs, l'adresse de ceux dont le profil est public. */
    Map<UUID, PublicHandle> findVisibleHandles(Collection<UUID> userIds);

    /** Crée ou remplace les réglages de l'utilisateur. */
    void save(PublicProfileSettings settings, Instant updatedAt);
}
