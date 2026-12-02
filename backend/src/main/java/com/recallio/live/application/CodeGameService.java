package com.recallio.live.application;

import com.recallio.content.SubjectDirectory;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.GameCodes;
import com.recallio.live.domain.JoinAttemptRepository;
import com.recallio.live.domain.LiveExceptions.GameCodeUnknownException;
import com.recallio.live.domain.LiveExceptions.LiveGameNotFoundException;
import com.recallio.live.domain.LiveExceptions.SubjectNotAvailableException;
import com.recallio.live.domain.LiveExceptions.TooManyCodeAttemptsException;
import com.recallio.live.domain.LiveExceptions.TooManyHostedGamesException;
import com.recallio.live.domain.LiveExceptions.TooManyLiveGamesException;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.Seat;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGameRepository;
import com.recallio.live.domain.PlayerColor;
import com.recallio.platform.domain.IdGenerator;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Les parties à code (ADR 0080) : en ouvrir une hors de tout groupe, sur un ou plusieurs sujets ; la trouver et la
 * rejoindre par son code à six chiffres ; en changer les réglages ; rejouer avec les mêmes joueurs. Une fois rejointe,
 * elle se joue comme toute partie live, par {@link LiveGameService}.
 *
 * <p>Pas de transaction ici non plus : les parties, leurs codes et les essais ratés vivent en mémoire.
 */
@ApplicationScoped
public class CodeGameService {

    /**
     * Les tirages tentés pour trouver un code libre. Avec 200 salles au plus pour un million de codes, le premier est
     * libre 9 998 fois sur 10 000 : vingt tirages pris d'affilée, c'est une instance qui ne tire plus au hasard.
     */
    static final int MAX_CODE_DRAWS = 20;

    private final LiveGameRepository games;
    private final LiveGameService liveGames;
    private final JoinAttemptRepository attempts;
    private final GameCodes codes;
    private final SubjectDirectory subjects;
    private final UserDirectory users;
    private final IdGenerator idGenerator;
    private final LiveMetrics metrics;
    private final LiveConfig liveConfig;
    private final CodeGameConfig config;
    private final Clock clock;

    public CodeGameService(
            LiveGameRepository games,
            LiveGameService liveGames,
            JoinAttemptRepository attempts,
            GameCodes codes,
            SubjectDirectory subjects,
            UserDirectory users,
            IdGenerator idGenerator,
            LiveMetrics metrics,
            LiveConfig liveConfig,
            CodeGameConfig config,
            Clock clock) {
        this.games = games;
        this.liveGames = liveGames;
        this.attempts = attempts;
        this.codes = codes;
        this.subjects = subjects;
        this.users = users;
        this.idGenerator = idGenerator;
        this.metrics = metrics;
        this.liveConfig = liveConfig;
        this.config = config;
        this.clock = clock;
    }

    /** Ce que l'on montre d'une partie à qui vient de taper son code, avant qu'il la rejoigne. */
    public record Lookup(String hostName, List<String> subjectSlugs, int playerCount) {

        public Lookup {
            subjectSlugs = List.copyOf(subjectSlugs);
        }
    }

    /**
     * Ouvre une partie à code, dont l'utilisateur est l'hôte ; il y a sa place d'emblée.
     *
     * @param displayName son pseudo dans la partie ; {@code null} ou vide : le nom de son profil
     * @throws SubjectNotAvailableException si l'un des sujets n'est pas publié
     * @throws TooManyLiveGamesException si l'instance a atteint sa limite de parties
     * @throws TooManyHostedGamesException si le compte a déjà trop de parties ouvertes
     */
    public Snapshot open(UserRef user, CodeGameSettings settings, @Nullable String displayName, PlayerColor color) {
        requirePublished(settings);
        Seat seat = new Seat(nameOf(user, displayName), color);
        return open(user.id(), settings, Map.of(user.id(), seat)).snapshot();
    }

    /**
     * Ce que le code désigne, sans rejoindre la partie. Un essai raté compte autant qu'en la rejoignant : sinon cette
     * route servirait à deviner les codes.
     *
     * @throws GameCodeUnknownException si le code ne mène à aucune salle d'attente
     * @throws TooManyCodeAttemptsException si le compte a épuisé ses essais
     */
    public Lookup lookup(UserRef user, String rawCode) {
        LiveGame game = lobbyOf(user, rawCode);
        Snapshot snapshot = game.snapshot();
        String hostName = game.hostName();
        return new Lookup(
                hostName == null ? LiveGameService.UNKNOWN_PLAYER : hostName,
                snapshot.subjectSlugs(),
                snapshot.players().size());
    }

    /**
     * Donne à l'utilisateur sa place dans la partie de ce code, avec son pseudo et sa couleur. Il la suit ensuite par
     * son identifiant, et s'y reconnecte sans redonner le code.
     *
     * @param displayName son pseudo dans la partie ; {@code null} ou vide : le nom de son profil
     * @throws GameCodeUnknownException si le code ne mène à aucune salle d'attente
     * @throws TooManyCodeAttemptsException si le compte a épuisé ses essais
     * @throws com.recallio.live.domain.LiveExceptions.LiveGameFullException si la partie est complète
     */
    public Snapshot join(UserRef user, String rawCode, @Nullable String displayName, PlayerColor color) {
        LiveGame game = lobbyOf(user, rawCode);
        Instant before = game.phaseEndsAt();
        Snapshot joined = game.admit(user.id(), nameOf(user, displayName), color)
                // La partie a démarré entre la lecture du code et l'arrivée : le code ne valait déjà plus.
                .orElseThrow(() -> failedAttempt(user, clock.instant()));
        return liveGames.changed(game, before, joined);
    }

    /**
     * L'hôte change les réglages de sa partie, tant qu'elle n'a pas démarré ; les joueurs présents le voient.
     *
     * @throws SubjectNotAvailableException si l'un des sujets n'est pas publié
     */
    public Snapshot updateSettings(UserRef user, UUID gameId, CodeGameSettings settings) {
        LiveGame game = liveGames.visibleGame(user, gameId);
        requirePublished(settings);
        Instant before = game.phaseEndsAt();
        return liveGames.changed(game, before, game.updateSettings(user.id(), settings, clock.instant()));
    }

    /**
     * « Rejouer avec les mêmes joueurs » : l'hôte d'une partie finie en ouvre une autre, aux mêmes réglages, où chaque
     * joueur de la première a déjà sa place. Ils l'apprennent par la partie finie, qui la désigne ; le nouveau code
     * sert à inviter quelqu'un de plus.
     */
    public Snapshot rematch(UserRef user, UUID gameId) {
        LiveGame finished = liveGames.visibleGame(user, gameId);
        CodeGameSettings settings = finished.settings();
        UUID nextId = finished.rematch(
                user.id(),
                existing -> games.findById(existing).isPresent(),
                () -> open(user.id(), requireSettings(finished, settings), finished.seats())
                        .id());
        liveGames.changed(finished, finished.phaseEndsAt(), finished.snapshot());
        return games.findById(nextId)
                .orElseThrow(() -> new LiveGameNotFoundException(nextId))
                .snapshot();
    }

    private static CodeGameSettings requireSettings(LiveGame game, @Nullable CodeGameSettings settings) {
        if (settings == null) {
            throw new IllegalStateException("La partie à code " + game.id() + " n'a pas de réglages");
        }
        return settings;
    }

    /** Enregistre une partie neuve sous un code libre, après les limites de l'instance et du compte. */
    private LiveGame open(UUID hostId, CodeGameSettings settings, Map<UUID, Seat> seats) {
        if (games.openCount() >= liveConfig.maxOpenGames()) {
            throw new TooManyLiveGamesException();
        }
        if (games.unfinishedCountHostedBy(hostId) >= config.maxHostedPerAccount()) {
            throw new TooManyHostedGamesException(config.maxHostedPerAccount());
        }
        Instant now = clock.instant();
        for (int draw = 0; draw < MAX_CODE_DRAWS; draw++) {
            LiveGame game = LiveGame.withCode(idGenerator.newId(), codes.next(), settings, hostId, seats, now);
            if (games.registerUnlessCodeTaken(game)) {
                liveGames.scheduleExpiryCheck(game);
                liveGames.scheduleLobbyDeadline(game);
                metrics.codeGameOpened();
                return game;
            }
        }
        throw new TooManyLiveGamesException();
    }

    /** La salle d'attente de ce code. Un compte bloqué est refusé même avec un bon code : sinon la limite n'arrête rien. */
    private LiveGame lobbyOf(UserRef user, String rawCode) {
        Instant now = clock.instant();
        if (attempts.isBlocked(user.id(), now)) {
            throw new TooManyCodeAttemptsException();
        }
        return GameCode.parse(rawCode).flatMap(games::findOpenByCode).orElseThrow(() -> failedAttempt(user, now));
    }

    /** Compte l'essai raté, et rend le refus : le même, que le code soit inconnu, mal formé, expiré ou déjà parti. */
    private GameCodeUnknownException failedAttempt(UserRef user, Instant now) {
        attempts.recordFailure(user.id(), now);
        metrics.codeAttemptFailed();
        return new GameCodeUnknownException();
    }

    /** Une partie à code ne porte que sur des sujets publiés : un brouillon ne se montre pas à ceux qui la rejoignent. */
    private void requirePublished(CodeGameSettings settings) {
        Set<String> published = Set.copyOf(subjects.publishedSubjectSlugs());
        settings.subjectSlugs().stream()
                .filter(slug -> !published.contains(slug))
                .findFirst()
                .ifPresent(slug -> {
                    throw new SubjectNotAvailableException(slug);
                });
    }

    private String nameOf(UserRef user, @Nullable String displayName) {
        if (displayName != null && !displayName.isBlank()) {
            return displayName.strip();
        }
        return users.displayNames(List.of(user.id())).getOrDefault(user.id(), LiveGameService.UNKNOWN_PLAYER);
    }
}
