package com.recallio.live.api;

import com.recallio.live.application.GuestPlayService;
import com.recallio.live.application.GuestRef;
import com.recallio.user.CurrentUser;
import com.recallio.user.UserRef;
import io.quarkus.security.UnauthorizedException;
import io.quarkus.security.identity.SecurityIdentity;
import jakarta.enterprise.context.RequestScoped;
import java.util.Optional;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Qui appelle une route du live ouverte aux invités (ADR 0082) : un compte, reconnu à son JWT comme partout ailleurs, ou
 * un invité, reconnu au jeton de sa partie. Un appelant qui n'est ni l'un ni l'autre reçoit 401, comme sur le reste de
 * l'API.
 *
 * <p>Le jeton d'un invité voyage dans l'en-tête {@link #GUEST_TOKEN_HEADER}, jamais dans une adresse ni dans un cookie.
 * Un JWT l'emporte : qui est connecté joue avec son compte.
 */
@RequestScoped
class LiveCallers {

    /** L'en-tête qui porte le jeton d'un invité, en REST comme à l'ouverture du WebSocket (par le sous-protocole). */
    static final String GUEST_TOKEN_HEADER = "X-Guest-Token";

    private final SecurityIdentity identity;
    private final CurrentUser currentUser;
    private final GuestPlayService guests;

    LiveCallers(SecurityIdentity identity, CurrentUser currentUser, GuestPlayService guests) {
        this.identity = identity;
        this.currentUser = currentUser;
        this.guests = guests;
    }

    /** Le compte de la requête ; vide si elle ne porte pas de JWT. */
    Optional<UserRef> account() {
        return identity.isAnonymous() ? Optional.empty() : Optional.of(currentUser.get());
    }

    /**
     * L'invité que ce jeton désigne dans cette partie.
     *
     * @throws UnauthorizedException si le jeton est absent, inventé, expiré ou celui d'une autre partie : 401
     */
    GuestRef guest(UUID gameId, @Nullable String guestToken) {
        return guests.guest(gameId, guestToken).orElseThrow(UnauthorizedException::new);
    }
}
