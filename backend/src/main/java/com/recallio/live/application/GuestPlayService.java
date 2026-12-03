package com.recallio.live.application;

import com.recallio.live.application.CodeGameService.Lookup;
import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.GuestName;
import com.recallio.live.domain.GuestToken;
import com.recallio.live.domain.GuestTokens;
import com.recallio.live.domain.JoinAttemptRepository;
import com.recallio.live.domain.LiveExceptions.GameCodeUnknownException;
import com.recallio.live.domain.LiveExceptions.InvalidGuestNameException;
import com.recallio.live.domain.LiveExceptions.LiveGameNotFoundException;
import com.recallio.live.domain.LiveExceptions.TooManyGuestAttemptsException;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGameRepository;
import com.recallio.live.domain.PlayerColor;
import com.recallio.platform.domain.IdGenerator;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Clock;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Jouer sans compte (ADR 0082) : tout ce qu'un invité peut faire, et rien d'autre. Il trouve une partie à code par ses
 * six chiffres, la rejoint avec un pseudo, la suit, y répond. Il n'ouvre pas de partie, ne la règle pas, ne la démarre
 * pas et ne la rejoue pas : ces cas d'usage sont ailleurs ({@link CodeGameService}, {@link LiveGameService}) et ne
 * connaissent que des comptes.
 *
 * <p>Rejoindre rend un jeton, qui ne vaut que pour cette partie ; chaque requête suivante le présente, et
 * {@link #guest} le change en {@link GuestRef}. Une partie de groupe n'a pas d'invité.
 */
@ApplicationScoped
public class GuestPlayService {

    private final LiveGameRepository games;
    private final LiveGameService liveGames;
    private final JoinAttemptRepository attempts;
    private final GuestTokens tokens;
    private final IdGenerator idGenerator;
    private final LiveMetrics metrics;
    private final Clock clock;

    public GuestPlayService(
            LiveGameRepository games,
            LiveGameService liveGames,
            JoinAttemptRepository attempts,
            GuestTokens tokens,
            IdGenerator idGenerator,
            LiveMetrics metrics,
            Clock clock) {
        this.games = games;
        this.liveGames = liveGames;
        this.attempts = attempts;
        this.tokens = tokens;
        this.idGenerator = idGenerator;
        this.metrics = metrics;
        this.clock = clock;
    }

    /**
     * La place qu'un invité vient de recevoir.
     *
     * @param token son jeton : rendu cette seule fois, le serveur n'en garde que l'empreinte
     */
    public record GuestSeat(GuestRef guest, GuestToken token, Snapshot game) {}

    /**
     * Ce que le code désigne, pour un visiteur sans compte. Une partie réservée aux comptes répond comme un code
     * inconnu.
     *
     * @throws GameCodeUnknownException si le code ne mène à aucune salle d'attente ouverte aux invités
     * @throws TooManyGuestAttemptsException si trop de codes ont été ratés sans compte
     */
    public Lookup lookup(String rawCode) {
        LiveGame game = lobbyOf(rawCode, clock.instant());
        Snapshot snapshot = game.snapshot();
        String hostName = game.hostName();
        return new Lookup(
                hostName == null ? LiveGameService.UNKNOWN_PLAYER : hostName,
                snapshot.subjectSlugs(),
                snapshot.players().size());
    }

    /**
     * Donne une place à un invité dans la partie de ce code, sous un pseudo rendu unique dans la partie, et le jeton
     * qui la prouve. Chaque appel donne une nouvelle place : un invité n'a pas d'identité à reconnaître.
     *
     * @throws InvalidGuestNameException si le pseudo est absent ou n'est pas permis
     * @throws GameCodeUnknownException si le code ne mène à aucune salle d'attente ouverte aux invités
     * @throws TooManyGuestAttemptsException si trop de codes ont été ratés sans compte
     * @throws com.recallio.live.domain.LiveExceptions.LiveGameFullException si la partie est complète
     */
    public GuestSeat join(String rawCode, @Nullable String displayName, PlayerColor color) {
        String name = GuestName.parse(displayName);
        Instant now = clock.instant();
        LiveGame game = lobbyOf(rawCode, now);
        UUID guestId = idGenerator.newId();
        GuestToken token = tokens.next();
        Instant before = game.phaseEndsAt();
        Snapshot joined = game.admitGuest(guestId, name, color, token, now)
                // La partie a démarré, ou s'est fermée aux invités, entre la lecture du code et l'arrivée.
                .orElseThrow(() -> failedAttempt(now));
        liveGames.changed(game, before, joined);
        metrics.guestJoined();
        return new GuestSeat(new GuestRef(guestId, game.id()), token, joined);
    }

    /**
     * L'invité que ce jeton désigne dans cette partie. Vide si le jeton est absent, inventé, expiré, ou celui d'une
     * autre partie : l'appelant n'apprend pas lequel.
     */
    public Optional<GuestRef> guest(UUID gameId, @Nullable String presentedToken) {
        if (presentedToken == null || presentedToken.length() != GuestToken.LENGTH) {
            return Optional.empty();
        }
        return games.findById(gameId)
                .flatMap(game -> game.guestHolding(presentedToken, clock.instant()))
                .map(guestId -> new GuestRef(guestId, gameId));
    }

    /** L'état de sa partie. */
    public Snapshot game(GuestRef guest) {
        return gameOf(guest).snapshot();
    }

    /** Une connexion de l'invité à sa partie ; il la rejoint où elle en est, et s'y reconnecte de la même façon. */
    public Snapshot connect(GuestRef guest) {
        return liveGames.connect(gameOf(guest), guest.id(), LiveGameService.UNKNOWN_PLAYER);
    }

    /** La réponse de l'invité à la question en cours. */
    public Snapshot answer(GuestRef guest, int questionIndex, Set<Integer> selected) {
        return liveGames.answer(gameOf(guest), guest.id(), questionIndex, selected);
    }

    /** Sa partie, tant qu'elle existe et qu'il y a sa place : le jeton l'a déjà dit, la mémoire a pu changer depuis. */
    private LiveGame gameOf(GuestRef guest) {
        return games.findById(guest.gameId())
                .filter(game -> game.isGuest(guest.id()))
                .orElseThrow(() -> new LiveGameNotFoundException(guest.gameId()));
    }

    /**
     * La salle d'attente de ce code, si elle accueille les invités. Quand trop de codes ont été ratés sans compte, tout
     * visiteur est refusé, même avec un bon code : sinon la limite n'arrêterait rien.
     */
    private LiveGame lobbyOf(String rawCode, Instant now) {
        if (attempts.isAnonymousBlocked(now)) {
            throw new TooManyGuestAttemptsException();
        }
        return GameCode.parse(rawCode)
                .flatMap(games::findOpenByCode)
                .filter(LiveGame::acceptsGuests)
                .orElseThrow(() -> failedAttempt(now));
    }

    /** Compte l'essai raté, et rend le refus : le même pour un code inconnu et pour une partie réservée aux comptes. */
    private GameCodeUnknownException failedAttempt(Instant now) {
        attempts.recordAnonymousFailure(now);
        metrics.codeAttemptFailed();
        return new GameCodeUnknownException();
    }
}
