package com.recallio.live.api;

import com.recallio.live.application.GuestPlayService;
import com.recallio.live.application.GuestRef;
import com.recallio.live.application.LiveGameService;
import com.recallio.live.domain.LiveExceptions.LiveGameNotFoundException;
import com.recallio.platform.domain.ConflictException;
import com.recallio.platform.domain.DomainException;
import com.recallio.platform.domain.ResourceNotFoundException;
import com.recallio.user.CurrentUser;
import io.quarkus.security.identity.SecurityIdentity;
import io.quarkus.websockets.next.CloseReason;
import io.quarkus.websockets.next.OnClose;
import io.quarkus.websockets.next.OnOpen;
import io.quarkus.websockets.next.UserData.TypedKey;
import io.quarkus.websockets.next.WebSocket;
import io.quarkus.websockets.next.WebSocketConnection;
import java.util.UUID;

/**
 * Le direct d'une partie (ADR 0021). Chaque connexion rejoint la partie et la quitte en se fermant ; à chaque
 * changement, {@link LiveGameBroadcaster} diffuse l'état de la partie à toutes ses connexions. Les commandes (démarrer,
 * répondre) passent par l'API REST ({@link LiveGamesResource}) : le WebSocket ne sert qu'à recevoir.
 *
 * <p>L'ouverture est authentifiée par le même JWT que l'API REST, transmis par le sous-protocole ; un refus ferme la
 * connexion avec un code applicatif (4404, 4409, 4422). Une partie à code s'ouvre à qui y a sa place, pour avoir donné
 * son code (ADR 0080) ; si sa salle d'attente ferme sans que la partie démarre, ses connexions sont fermées (4410).
 *
 * <p>Un invité, sans compte, l'ouvre avec le jeton de sa partie, transmis de la même façon (ADR 0082). Qui n'a ni JWT ni
 * jeton d'invité valable n'arrive pas jusqu'ici : {@link LiveSocketAccessPolicy} le refuse avant le changement de
 * protocole, d'où l'absence d'annotation de sécurité sur cette classe.
 */
@WebSocket(path = "/api/v1/live/{gameId}", endpointId = LiveGameSocket.ENDPOINT_ID)
public class LiveGameSocket {

    static final String ENDPOINT_ID = "live-game";

    /** Codes de fermeture applicatifs (plage 4000-4999 de la RFC 6455), calqués sur les statuts HTTP. */
    static final int CLOSE_NOT_FOUND = 4404;

    static final int CLOSE_CONFLICT = 4409;
    static final int CLOSE_REFUSED = 4422;

    /**
     * La salle d'attente d'une partie à code a fermé sans que la partie démarre (ADR 0080), ou son hôte l'a quittée en
     * n'y laissant que des invités (ADR 0082).
     */
    static final int CLOSE_GONE = 4410;

    /**
     * Le joueur de la connexion, compte ou invité, gardé pour son départ : à la fermeture, la requête d'ouverture est
     * loin.
     */
    private static final TypedKey<UUID> PLAYER_ID = new TypedKey<>("playerId");

    private final LiveGameService games;
    private final GuestPlayService guests;
    private final CurrentUser currentUser;
    private final SecurityIdentity identity;
    private final WebSocketConnection connection;

    public LiveGameSocket(
            LiveGameService games,
            GuestPlayService guests,
            CurrentUser currentUser,
            SecurityIdentity identity,
            WebSocketConnection connection) {
        this.games = games;
        this.guests = guests;
        this.currentUser = currentUser;
        this.identity = identity;
        this.connection = connection;
    }

    @OnOpen
    public void onOpen() {
        try {
            UUID gameId = UUID.fromString(connection.pathParam("gameId"));
            if (identity.isAnonymous()) {
                openAsGuest(gameId);
            } else {
                var user = currentUser.get();
                // Retenu avant de rejoindre : la diffusion qui suit inclut déjà cette connexion.
                connection.userData().put(PLAYER_ID, user.id());
                games.join(user, gameId);
            }
        } catch (DomainException | IllegalArgumentException e) {
            connection.userData().remove(PLAYER_ID);
            connection.closeAndAwait(new CloseReason(closeCode(e), e.getMessage()));
        }
    }

    /** Le jeton a déjà été vérifié avant le changement de protocole ; la partie a pu fermer entre-temps. */
    private void openAsGuest(UUID gameId) {
        String token = connection.handshakeRequest().header(LiveCallers.GUEST_TOKEN_HEADER);
        GuestRef guest = guests.guest(gameId, token).orElseThrow(() -> new LiveGameNotFoundException(gameId));
        connection.userData().put(PLAYER_ID, guest.id());
        guests.connect(guest);
    }

    @OnClose
    public void onClose() {
        UUID playerId = connection.userData().get(PLAYER_ID);
        if (playerId != null) {
            games.leave(playerId, UUID.fromString(connection.pathParam("gameId")));
        }
    }

    private static int closeCode(RuntimeException e) {
        return switch (e) {
            case ResourceNotFoundException _ -> CLOSE_NOT_FOUND;
            case ConflictException _ -> CLOSE_CONFLICT;
            case IllegalArgumentException _ -> CLOSE_NOT_FOUND; // identifiant de partie mal formé
            default -> CLOSE_REFUSED;
        };
    }
}
