package com.recallio.live.api;

import com.recallio.live.application.GuestPlayService;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.vertx.http.runtime.security.HttpSecurityPolicy;
import io.smallrye.mutiny.Uni;
import io.vertx.ext.web.RoutingContext;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.UUID;

/**
 * Qui peut ouvrir le WebSocket d'une partie (ADR 0082) : un compte, authentifié par son JWT comme avant (ADR 0021), ou
 * un invité qui présente le jeton de cette partie. Tout autre appelant est refusé avant le changement de protocole, par
 * un 401, comme sur le reste de l'API. Nommée dans {@code application.properties}, pour le seul chemin du WebSocket.
 *
 * <p>Rien ne bloque ici : les parties et leurs jetons sont en mémoire. Le droit du compte sur la partie (son groupe, sa
 * place) se vérifie à l'ouverture, dans {@link LiveGameSocket}.
 */
@ApplicationScoped
public class LiveSocketAccessPolicy implements HttpSecurityPolicy {

    static final String NAME = "live-socket";

    private final GuestPlayService guests;

    public LiveSocketAccessPolicy(GuestPlayService guests) {
        this.guests = guests;
    }

    @Override
    public String name() {
        return NAME;
    }

    @Override
    public Uni<CheckResult> checkPermission(
            RoutingContext request, Uni<SecurityIdentity> identity, AuthorizationRequestContext requestContext) {
        return identity.map(
                caller -> !caller.isAnonymous() || holdsGuestSeat(request) ? CheckResult.PERMIT : CheckResult.DENY);
    }

    /** Vrai si la requête porte le jeton d'un invité de la partie que son adresse désigne. */
    private boolean holdsGuestSeat(RoutingContext request) {
        String token = request.request().getHeader(LiveCallers.GUEST_TOKEN_HEADER);
        String path = request.normalizedPath();
        try {
            UUID gameId = UUID.fromString(path.substring(path.lastIndexOf('/') + 1));
            return guests.guest(gameId, token).isPresent();
        } catch (IllegalArgumentException e) {
            return false; // l'adresse ne désigne pas une partie
        }
    }
}
