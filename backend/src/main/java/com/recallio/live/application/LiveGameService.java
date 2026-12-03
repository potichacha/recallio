package com.recallio.live.application;

import com.recallio.group.GroupMembers;
import com.recallio.group.GroupReviewScopes;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.LiveExceptions.LiveGameAlreadyOpenException;
import com.recallio.live.domain.LiveExceptions.LiveGameNotFoundException;
import com.recallio.live.domain.LiveExceptions.SubjectNotInGroupException;
import com.recallio.live.domain.LiveExceptions.TooManyLiveGamesException;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGameRepository;
import com.recallio.live.domain.LiveGameResult;
import com.recallio.live.domain.LiveGameStatus;
import com.recallio.live.domain.LiveQuestion;
import com.recallio.live.domain.LiveResultRepository;
import com.recallio.live.domain.LiveTiming;
import com.recallio.platform.domain.IdGenerator;
import com.recallio.platform.domain.ResourceNotFoundException;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Les parties live (CLAUDE.md, section 6.5 ; ADR 0021 et 0022) : ouvrir celle d'un groupe, puis, pour toute partie, la
 * rejoindre, la démarrer, y répondre. Une partie à code s'ouvre et se règle par {@link CodeGameService} (ADR 0080), et se
 * joue ici, comme celle d'un groupe. Chaque changement est diffusé aux joueurs ({@link LiveGameEvents}), et chaque étape
 * programme son propre réveil ({@link LiveScheduler}).
 *
 * <p>Qui n'a pas le droit de voir une partie reçoit 404 : pour celle d'un groupe, qui n'en est pas membre ; pour une
 * partie à code, qui n'y a pas sa place, faute d'avoir donné le bon code. Les méthodes publiques ne connaissent que des
 * comptes ; un invité passe par {@link GuestPlayService} (ADR 0082), qui partage avec elles la connexion et la réponse.
 *
 * <p>Pas de transaction ici : les parties vivent en mémoire, et les modules lus (group, user, content) ouvrent les leurs.
 * Le réveil d'une partie s'exécute sur la boucle d'événements, sans rien qui bloque.
 */
@ApplicationScoped
public class LiveGameService {

    /** Un membre dont le profil a disparu reste affiché, sans nom. */
    static final String UNKNOWN_PLAYER = "Joueur";

    /** Le groupe montre ses dernières parties ; les plus anciennes n'ont plus d'intérêt. */
    static final int RECENT_RESULTS = 5;

    private final LiveGameRepository games;
    private final LiveResultRepository results;
    private final LiveQuestionDraw draw;
    private final LiveGameEvents events;
    private final LiveScheduler scheduler;
    private final LiveMetrics metrics;
    private final GroupMembers members;
    private final GroupReviewScopes groupScopes;
    private final UserDirectory users;
    private final IdGenerator idGenerator;
    private final LiveConfig config;
    private final Clock clock;

    public LiveGameService(
            LiveGameRepository games,
            LiveResultRepository results,
            LiveQuestionDraw draw,
            LiveGameEvents events,
            LiveScheduler scheduler,
            LiveMetrics metrics,
            GroupMembers members,
            GroupReviewScopes groupScopes,
            UserDirectory users,
            IdGenerator idGenerator,
            LiveConfig config,
            Clock clock) {
        this.games = games;
        this.results = results;
        this.draw = draw;
        this.events = events;
        this.scheduler = scheduler;
        this.metrics = metrics;
        this.members = members;
        this.groupScopes = groupScopes;
        this.users = users;
        this.idGenerator = idGenerator;
        this.config = config;
        this.clock = clock;
    }

    /**
     * Ouvre une partie, dont l'utilisateur est l'hôte.
     *
     * @throws SubjectNotInGroupException si le sujet n'est pas l'un de ceux du groupe
     * @throws LiveGameAlreadyOpenException si le groupe a déjà une partie ouverte
     */
    public Snapshot open(UserRef user, UUID groupId, String subjectSlug) {
        if (!groupScopes.of(user, groupId).subjectSlugs().contains(subjectSlug)) {
            throw new SubjectNotInGroupException(subjectSlug);
        }
        Instant now = clock.instant();
        closeIfOver(groupId, now);
        if (games.openCount() >= config.maxOpenGames()) {
            throw new TooManyLiveGamesException();
        }
        LiveGame game = new LiveGame(idGenerator.newId(), groupId, subjectSlug, user.id(), now);
        if (games.registerUnlessGroupHasOne(game).isPresent()) {
            throw new LiveGameAlreadyOpenException();
        }
        scheduleExpiryCheck(game);
        return game.snapshot();
    }

    /** Les dernières parties finies du groupe, avec leur classement. */
    public List<LiveGameResult> recentResults(UserRef user, UUID groupId) {
        members.requireMember(user, groupId);
        return results.recentOfGroup(groupId, RECENT_RESULTS);
    }

    /** La partie ouverte du groupe, s'il y en a une. */
    public Optional<Snapshot> openGameOf(UserRef user, UUID groupId) {
        members.requireMember(user, groupId);
        closeIfOver(groupId, clock.instant());
        return games.findOpenByGroup(groupId).map(LiveGame::snapshot);
    }

    public Snapshot game(UserRef user, UUID gameId) {
        return visibleGame(user, gameId).snapshot();
    }

    /** Une connexion de l'utilisateur à la partie ; il la rejoint où elle en est. */
    public Snapshot join(UserRef user, UUID gameId) {
        LiveGame game = visibleGame(user, gameId);
        // Dans une partie à code, le pseudo est celui de la place : le profil n'est pas lu.
        String name = game.isCodeGame()
                ? UNKNOWN_PLAYER
                : users.displayNames(List.of(user.id())).getOrDefault(user.id(), UNKNOWN_PLAYER);
        return connect(game, user.id(), name);
    }

    /** Une connexion d'un joueur à une partie qu'il a le droit de voir : l'appelant l'a vérifié. */
    Snapshot connect(LiveGame game, UUID playerId, String name) {
        Instant before = game.phaseEndsAt();
        return changed(game, before, game.join(playerId, name, clock.instant()));
    }

    /**
     * Une connexion de moins, d'un compte ou d'un invité. Une partie que son dernier joueur quitte est fermée ; une
     * salle d'attente où l'hôte ne laisse que des invités l'est aussi, et ses connexions avec elle (ADR 0082) : un
     * invité ne devient pas l'hôte, personne ne pourrait la démarrer.
     */
    public void leave(UUID playerId, UUID gameId) {
        games.findById(gameId).ifPresent(game -> {
            Instant before = game.phaseEndsAt();
            Snapshot snapshot = game.leave(playerId, clock.instant());
            if (game.isEmpty()) {
                games.remove(game);
            } else if (game.isLeftToGuests()) {
                games.remove(game);
                events.closed(gameId);
                metrics.lobbyLeftToGuests();
            } else {
                changed(game, before, snapshot);
            }
        });
    }

    /**
     * L'hôte démarre la partie : les questions sont tirées, la première est posée à tous. Le code d'une partie à code
     * cesse de valoir.
     */
    public Snapshot start(UserRef user, UUID gameId) {
        LiveGame game = visibleGame(user, gameId);
        CodeGameSettings settings = game.settings();
        UUID groupId = game.groupId();
        List<LiveQuestion> questions;
        LiveTiming timing;
        if (groupId != null) {
            Set<String> themes = groupScopes.of(user, groupId).themeSlugs();
            questions = draw.draw(game.subjectSlug(), themes);
            timing = config.timing();
        } else if (settings != null) {
            questions = draw.draw(settings);
            timing = new LiveTiming(
                    Duration.ofSeconds(settings.questionSeconds()),
                    config.timing().reveal());
        } else {
            throw new IllegalStateException("La partie " + gameId + " n'a ni groupe ni réglages");
        }
        Instant before = game.phaseEndsAt();
        Snapshot started = changed(game, before, game.start(user.id(), questions, timing, clock.instant()));
        games.releaseCode(game);
        metrics.gameStarted();
        return started;
    }

    /** La réponse d'un joueur à la question en cours ; la correction n'est diffusée qu'à la fin de la question. */
    public Snapshot answer(UserRef user, UUID gameId, int questionIndex, Set<Integer> selected) {
        return answer(visibleGame(user, gameId), user.id(), questionIndex, selected);
    }

    /** La réponse d'un joueur à une partie qu'il a le droit de voir : l'appelant l'a vérifié. */
    Snapshot answer(LiveGame game, UUID playerId, int questionIndex, Set<Integer> selected) {
        Instant before = game.phaseEndsAt();
        Snapshot answered = changed(game, before, game.answer(playerId, questionIndex, selected, clock.instant()));
        metrics.answerReceived();
        return answered;
    }

    /** L'hôte passe à la réponse sans attendre la fin du chrono (ADR 0080). */
    public Snapshot skipToReveal(UserRef user, UUID gameId) {
        LiveGame game = visibleGame(user, gameId);
        Instant before = game.phaseEndsAt();
        return changed(game, before, game.skipToReveal(user.id(), clock.instant()));
    }

    /**
     * Le réveil d'une partie, prévu pour l'échéance {@code dueAt} ; sur la boucle d'événements, il ne doit pas bloquer.
     * Un réveil périmé (l'étape a déjà changé : correction anticipée) est ignoré ; un réveil un peu en avance sur
     * l'horloge se reprogramme, sinon la partie resterait bloquée.
     */
    void wakeUp(UUID gameId, Instant dueAt) {
        games.findById(gameId).filter(game -> dueAt.equals(game.phaseEndsAt())).ifPresent(game -> {
            if (game.advance(clock.instant())) {
                Snapshot snapshot = changed(game, dueAt, game.snapshot());
                if (snapshot.status() == LiveGameStatus.FINISHED) {
                    // La base bloque : l'enregistrement quitte la boucle d'événements.
                    LiveGameResult result = game.result();
                    scheduler.runBlocking(() -> results.save(result));
                    metrics.gameFinished();
                    scheduleExpiryCheck(game);
                }
            } else {
                scheduler.wakeUpAt(dueAt, () -> wakeUp(gameId, dueAt));
            }
        });
    }

    /**
     * Diffuse le nouvel état et, si l'échéance a changé (nouvelle étape), programme le réveil correspondant : une réponse
     * ou une arrivée ne multiplie pas les minuteurs.
     */
    Snapshot changed(LiveGame game, @Nullable Instant endsBefore, Snapshot snapshot) {
        events.changed(snapshot);
        Instant endsAt = game.phaseEndsAt();
        if (endsAt != null && !endsAt.equals(endsBefore)) {
            scheduler.wakeUpAt(endsAt, () -> wakeUp(game.id(), endsAt));
        }
        return snapshot;
    }

    /**
     * La partie, si l'utilisateur a le droit de la voir.
     *
     * @throws LiveGameNotFoundException sinon, sans dire si elle existe
     */
    LiveGame visibleGame(UserRef user, UUID gameId) {
        LiveGame game = games.findById(gameId).orElseThrow(() -> new LiveGameNotFoundException(gameId));
        UUID groupId = game.groupId();
        if (groupId == null) {
            if (!game.hasSeat(user.id())) {
                throw new LiveGameNotFoundException(gameId);
            }
            return game;
        }
        try {
            members.requireMember(user, groupId);
        } catch (ResourceNotFoundException e) {
            throw new LiveGameNotFoundException(gameId);
        }
        return game;
    }

    /**
     * Une partie quitte la mémoire d'elle-même : salle jamais rejointe, ou partie finie depuis un moment, même si des
     * onglets restent ouverts (ADR 0024).
     */
    void scheduleExpiryCheck(LiveGame game) {
        UUID gameId = game.id();
        scheduler.wakeUpAt(game.expiryCheckAt(), () -> expireIfDue(gameId));
    }

    /** Une salle d'attente à code ferme à son échéance, même occupée (ADR 0080) : la vérification de ce moment-là. */
    void scheduleLobbyDeadline(LiveGame game) {
        UUID gameId = game.id();
        scheduler.wakeUpAt(game.lobbyDeadline(), () -> expireIfDue(gameId));
    }

    /**
     * Sur la boucle d'événements : rien qui bloque. Une salle d'attente qui ferme avec du monde dedans prévient ses
     * connexions ; une partie finie s'efface sans bruit, son classement reste à l'écran.
     */
    void expireIfDue(UUID gameId) {
        games.findById(gameId).filter(game -> game.isExpiredAt(clock.instant())).ifPresent(game -> {
            boolean waiting = game.snapshot().status() == LiveGameStatus.LOBBY && !game.isEmpty();
            games.remove(game);
            if (waiting) {
                events.closed(gameId);
                metrics.lobbyExpired();
            }
        });
    }

    private void closeIfOver(UUID groupId, Instant now) {
        games.findOpenByGroup(groupId).filter(game -> game.isOverAt(now)).ifPresent(games::remove);
    }
}
