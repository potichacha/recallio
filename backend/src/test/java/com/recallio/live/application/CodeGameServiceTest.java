package com.recallio.live.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.assertj.core.api.Assertions.tuple;

import com.recallio.content.CardChoice;
import com.recallio.content.CardDirectory;
import com.recallio.content.CardType;
import com.recallio.content.NotionInfo;
import com.recallio.content.SubjectDirectory;
import com.recallio.content.SubjectScope;
import com.recallio.live.application.CodeGameService.Lookup;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.JoinAttempts;
import com.recallio.live.domain.LiveExceptions.GameCodeUnknownException;
import com.recallio.live.domain.LiveExceptions.GameNotFinishedException;
import com.recallio.live.domain.LiveExceptions.HostOnlyException;
import com.recallio.live.domain.LiveExceptions.LiveGameNotFoundException;
import com.recallio.live.domain.LiveExceptions.NotEnoughQuestionsException;
import com.recallio.live.domain.LiveExceptions.SubjectNotAvailableException;
import com.recallio.live.domain.LiveExceptions.TooManyCodeAttemptsException;
import com.recallio.live.domain.LiveExceptions.TooManyHostedGamesException;
import com.recallio.live.domain.LiveExceptions.TooManyLiveGamesException;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.PlayerView;
import com.recallio.live.domain.LiveGame.Round;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGame.Standing;
import com.recallio.live.domain.LiveGameResult;
import com.recallio.live.domain.LiveGameStatus;
import com.recallio.live.domain.LiveResultRepository;
import com.recallio.live.domain.PlayerColor;
import com.recallio.live.infrastructure.InMemoryJoinAttemptRepository;
import com.recallio.live.infrastructure.InMemoryLiveGameRepository;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * Les parties à code (ADR 0080), sans base ni réseau : le code et ce qui le rend inutilisable, la limite d'essais, les
 * limites par compte et par instance, les réglages, le déroulé sur plusieurs sujets, la revanche, et les échéances d'une
 * salle d'attente. L'horloge et les minuteurs sont pilotés par le test.
 */
class CodeGameServiceTest {

    private static final Instant START = Instant.parse("2026-12-02T18:00:00Z");

    /** Une question sur deux vient de chaque sujet ; le premier choix est toujours le bon. */
    private static final CodeGameSettings SETTINGS = new CodeGameSettings(List.of("java", "go"), 6, 30, true);

    private static final int REVEAL_SECONDS = 5;
    private static final int MAX_OPEN_GAMES = 5;
    private static final int MAX_HOSTED = 2;

    private final MutableClock clock = new MutableClock(START);
    private final List<Wake> wakes = new ArrayList<>();
    private final List<Runnable> blockingTasks = new ArrayList<>();
    private final List<LiveGameResult> saved = new ArrayList<>();
    private final List<Snapshot> broadcast = new ArrayList<>();
    private final List<UUID> closed = new ArrayList<>();
    private final Deque<String> nextCodes = new ArrayDeque<>();
    private int drawnCodes;
    private final Catalogue catalogue = new Catalogue();
    private final InMemoryLiveGameRepository games = new InMemoryLiveGameRepository();
    private final LiveConfig liveConfig = new TestLiveConfig();

    private final LiveGameService liveGames = new LiveGameService(
            games,
            new LiveResultRepository() {
                @Override
                public void save(LiveGameResult result) {
                    saved.add(result);
                }

                @Override
                public List<LiveGameResult> recentOfGroup(UUID groupId, int limit) {
                    return List.of();
                }
            },
            new LiveQuestionDraw(catalogue, liveConfig),
            new LiveGameEvents() {
                @Override
                public void changed(Snapshot game) {
                    broadcast.add(game);
                }

                @Override
                public void closed(UUID gameId) {
                    closed.add(gameId);
                }
            },
            new LiveScheduler() {
                @Override
                public void wakeUpAt(Instant at, Runnable task) {
                    wakes.add(new Wake(at, task));
                }

                @Override
                public void runBlocking(Runnable task) {
                    blockingTasks.add(task);
                }
            },
            new LiveMetrics() {
                @Override
                public void gameStarted() {}

                @Override
                public void gameFinished() {}

                @Override
                public void answerReceived() {}
            },
            // Une partie à code n'a pas de groupe : le module group n'est jamais consulté.
            (_, _) -> {
                throw new AssertionError("une partie à code ne demande pas de groupe");
            },
            (_, _) -> {
                throw new AssertionError("une partie à code ne demande pas de groupe");
            },
            new Profiles(),
            UUID::randomUUID,
            liveConfig,
            clock);

    private final CodeGameService service = new CodeGameService(
            games,
            liveGames,
            new InMemoryJoinAttemptRepository(),
            this::nextCode,
            catalogue,
            new Profiles(),
            UUID::randomUUID,
            new LiveMetrics() {
                @Override
                public void gameStarted() {}

                @Override
                public void gameFinished() {}

                @Override
                public void answerReceived() {}
            },
            liveConfig,
            () -> MAX_HOSTED,
            clock);

    private final UserRef sam = user();
    private final UserRef ines = user();
    private final UserRef lina = user();

    @Test
    void shouldOpenAGameWithASixDigitCodeAndSeatItsHost() {
        nextCodes.add("483921");

        Snapshot game = service.open(sam, SETTINGS, "Sam", PlayerColor.ORANGE);

        assertThat(game.code()).isEqualTo(new GameCode("483921"));
        assertThat(game.status()).isEqualTo(LiveGameStatus.LOBBY);
        assertThat(game.groupId()).isNull();
        assertThat(game.hostId()).isEqualTo(sam.id());
        assertThat(game.settings()).isEqualTo(SETTINGS);
        assertThat(game.subjectSlugs()).containsExactly("java", "go");
        // L'hôte a sa place : il suit sa partie sans donner de code.
        assertThat(liveGames.join(sam, game.id()).players())
                .extracting(PlayerView::displayName, PlayerView::color, PlayerView::host)
                .containsExactly(tuple("Sam", PlayerColor.ORANGE, true));
    }

    @Test
    void shouldNameTheHostAfterHisProfileWhenHeGivesNoName() {
        Snapshot game = service.open(sam, SETTINGS, "  ", PlayerColor.DEFAULT);

        assertThat(liveGames.join(sam, game.id()).players())
                .extracting(PlayerView::displayName)
                .containsExactly(Profiles.NAME);
    }

    @Test
    void shouldRefuseASubjectThatIsNotPublished() {
        var withDraft = new CodeGameSettings(List.of("java", "brouillon"), 10, 20, true);

        assertThatThrownBy(() -> service.open(sam, withDraft, null, PlayerColor.DEFAULT))
                .isInstanceOf(SubjectNotAvailableException.class)
                .hasMessageContaining("brouillon");
        assertThat(games.openCount()).isZero();
    }

    @Test
    void shouldDrawAnotherCodeWhenALobbyAlreadyHasIt() {
        nextCodes.addAll(List.of("111111", "111111", "222222"));

        Snapshot first = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        Snapshot second = service.open(ines, SETTINGS, null, PlayerColor.DEFAULT);

        assertThat(first.code()).isEqualTo(new GameCode("111111"));
        assertThat(second.code()).isEqualTo(new GameCode("222222"));
    }

    @Test
    void shouldGiveUpWhenNoFreeCodeComesOut() {
        nextCodes.add("111111");
        service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        for (int draw = 0; draw < CodeGameService.MAX_CODE_DRAWS; draw++) {
            nextCodes.add("111111");
        }

        assertThatThrownBy(() -> service.open(ines, SETTINGS, null, PlayerColor.DEFAULT))
                .isInstanceOf(TooManyLiveGamesException.class);
        assertThat(games.openCount()).isOne();
    }

    @Test
    void shouldLimitTheUnfinishedGamesOfAnAccount() {
        for (int game = 0; game < MAX_HOSTED; game++) {
            service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        }

        assertThatThrownBy(() -> service.open(sam, SETTINGS, null, PlayerColor.DEFAULT))
                .isInstanceOf(TooManyHostedGamesException.class);
        // La limite est par compte : un autre ouvre la sienne.
        assertThat(service.open(ines, SETTINGS, null, PlayerColor.DEFAULT).hostId())
                .isEqualTo(ines.id());
    }

    @Test
    void shouldLimitTheGamesOfTheInstance() {
        for (int game = 0; game < MAX_OPEN_GAMES; game++) {
            service.open(user(), SETTINGS, null, PlayerColor.DEFAULT);
        }

        assertThatThrownBy(() -> service.open(sam, SETTINGS, null, PlayerColor.DEFAULT))
                .isInstanceOf(TooManyLiveGamesException.class);
    }

    @Test
    void shouldShowWhatACodeOpensBeforeJoining() {
        Snapshot game = service.open(sam, SETTINGS, "Lina", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());

        Lookup lookup = service.lookup(ines, spaced(game));

        assertThat(lookup).isEqualTo(new Lookup("Lina", List.of("java", "go"), 1));
        assertThat(games.findById(game.id()).orElseThrow().hasSeat(ines.id()))
                .as("regarder n'est pas rejoindre")
                .isFalse();
    }

    @Test
    void shouldSeatWhoGivesTheCodeAndHideTheGameFromWhoDoesNot() {
        Snapshot game = service.open(sam, SETTINGS, "Sam", PlayerColor.DEFAULT);

        assertThatThrownBy(() -> liveGames.game(ines, game.id())).isInstanceOf(LiveGameNotFoundException.class);
        assertThatThrownBy(() -> liveGames.join(ines, game.id())).isInstanceOf(LiveGameNotFoundException.class);

        Snapshot joined = service.join(ines, codeOf(game), "Inès", PlayerColor.GREEN);

        assertThat(joined.id()).isEqualTo(game.id());
        assertThat(liveGames.join(ines, game.id()).players())
                .extracting(PlayerView::displayName, PlayerView::color)
                .containsExactly(tuple("Inès", PlayerColor.GREEN));
        assertThatThrownBy(() -> liveGames.game(lina, game.id())).isInstanceOf(LiveGameNotFoundException.class);
    }

    @Test
    void shouldAnswerTheSameToAnUnknownAMalformedAStartedAndAnExpiredCode() {
        Snapshot started = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        liveGames.join(sam, started.id());
        liveGames.start(sam, started.id());
        Snapshot expired = service.open(lina, SETTINGS, null, PlayerColor.DEFAULT);
        clock.set(START.plus(LiveGame.ABANDONED_AFTER));
        liveGames.expireIfDue(expired.id());
        assertThat(games.findById(expired.id())).isEmpty();

        List<GameCodeUnknownException> refusals = List.of(
                refusal(() -> service.join(ines, "000001", "Inès", PlayerColor.DEFAULT)),
                refusal(() -> service.join(ines, "pas un code", "Inès", PlayerColor.DEFAULT)),
                refusal(() -> service.join(ines, codeOf(started), "Inès", PlayerColor.DEFAULT)),
                refusal(() -> service.join(ines, codeOf(expired), "Inès", PlayerColor.DEFAULT)),
                refusal(() -> service.lookup(ines, "000001")),
                refusal(() -> service.lookup(ines, codeOf(started))),
                refusal(() -> service.lookup(ines, codeOf(expired))));

        assertThat(refusals).extracting(GameCodeUnknownException::code).containsOnly(GameCodeUnknownException.CODE);
        assertThat(refusals)
                .extracting(GameCodeUnknownException::detail)
                .containsOnly(refusals.getFirst().detail());
    }

    @Test
    void shouldBlockAnAccountAfterTooManyWrongCodesEvenWithTheRightOne() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        for (int failure = 0; failure < JoinAttempts.MAX_FAILURES; failure++) {
            // Les deux routes comptent : chercher un code sert autant à le deviner que le rejoindre.
            if (failure % 2 == 0) {
                refusal(() -> service.lookup(ines, "000001"));
            } else {
                refusal(() -> service.join(ines, "000001", "Inès", PlayerColor.DEFAULT));
            }
        }

        assertThatThrownBy(() -> service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT))
                .isInstanceOf(TooManyCodeAttemptsException.class);
        assertThatThrownBy(() -> service.lookup(ines, codeOf(game))).isInstanceOf(TooManyCodeAttemptsException.class);
        // La limite est par compte.
        assertThat(service.lookup(lina, codeOf(game)).playerCount()).isZero();

        // La fenêtre finie, le bon code marche de nouveau.
        clock.set(START.plus(JoinAttempts.WINDOW));
        assertThat(service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT).id())
                .isEqualTo(game.id());
    }

    @Test
    void shouldNotCountARightCodeAsAnAttempt() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);

        for (int attempt = 0; attempt < JoinAttempts.MAX_FAILURES + 5; attempt++) {
            service.lookup(ines, codeOf(game));
        }

        assertThat(service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT).id())
                .isEqualTo(game.id());
    }

    @Test
    void shouldFreeTheCodeOfAStartedGameForAnotherLobby() {
        nextCodes.addAll(List.of("483921", "483921"));
        Snapshot first = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        liveGames.join(sam, first.id());
        Snapshot started = liveGames.start(sam, first.id());
        assertThat(started.code())
                .as("le code ne sort plus une fois la partie démarrée")
                .isNull();

        Snapshot second = service.open(ines, SETTINGS, null, PlayerColor.DEFAULT);

        assertThat(second.code()).isEqualTo(new GameCode("483921"));
        assertThat(service.join(lina, "483921", "Lina", PlayerColor.DEFAULT).id())
                .as("le code mène à la nouvelle salle, pas à la partie commencée")
                .isEqualTo(second.id());
    }

    @Test
    void shouldLetOnlyTheHostChangeTheSettingsAndTellThePlayers() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT);
        var updated = new CodeGameSettings(List.of("go"), 20, 15, true);

        assertThatThrownBy(() -> service.updateSettings(ines, game.id(), updated))
                .isInstanceOf(HostOnlyException.class);
        assertThatThrownBy(() -> service.updateSettings(lina, game.id(), updated))
                .as("qui n'a pas sa place ne voit pas la partie")
                .isInstanceOf(LiveGameNotFoundException.class);
        assertThatThrownBy(() -> service.updateSettings(
                        sam, game.id(), new CodeGameSettings(List.of("brouillon"), 10, 20, true)))
                .isInstanceOf(SubjectNotAvailableException.class);
        broadcast.clear();

        Snapshot changed = service.updateSettings(sam, game.id(), updated);

        assertThat(changed.settings()).isEqualTo(updated);
        assertThat(broadcast).extracting(Snapshot::settings).containsExactly(updated);
        assertThat(service.lookup(lina, codeOf(game)).subjectSlugs()).containsExactly("go");
    }

    @Test
    void shouldPlayAGameOnTwoSubjectsWithTheChosenTimerAndKeepItsResultWithoutAGroup() {
        Snapshot game = service.open(sam, SETTINGS, "Sam", PlayerColor.DEFAULT);
        service.join(ines, codeOf(game), "Inès", PlayerColor.GREEN);
        liveGames.join(sam, game.id());
        liveGames.join(ines, game.id());

        Snapshot started = liveGames.start(sam, game.id());

        Round first = Objects.requireNonNull(started.round());
        assertThat(first.total()).isEqualTo(SETTINGS.questionCount());
        assertThat(first.endsAt())
                .as("le chrono est celui des réglages")
                .isEqualTo(START.plusSeconds(SETTINGS.questionSeconds()));
        List<String> subjects = new ArrayList<>();
        for (int question = 0; question < SETTINGS.questionCount(); question++) {
            Round round = Objects.requireNonNull(liveGames.game(sam, game.id()).round());
            subjects.add(Objects.requireNonNull(round.question().subjectSlug()));
            assertThat(round.question().topic())
                    .isEqualTo("Thème de " + round.question().subjectSlug());
            clock.set(clock.instant().plusSeconds(3));
            liveGames.answer(sam, game.id(), question, Set.of(0));
            liveGames.answer(ines, game.id(), question, Set.of(1));
            // Tous ont répondu : la correction, puis la question suivante à son échéance.
            clock.set(clock.instant().plusSeconds(REVEAL_SECONDS));
            runDueWakes();
        }

        assertThat(subjects)
                .as("les deux sujets à parts égales")
                .filteredOn("java"::equals)
                .hasSize(3);
        assertThat(subjects).filteredOn("go"::equals).hasSize(3);
        Snapshot finished = liveGames.game(sam, game.id());
        assertThat(finished.status()).isEqualTo(LiveGameStatus.FINISHED);
        assertThat(finished.standings()).extracting(Standing::displayName).containsExactly("Sam", "Inès");
        assertThat(finished.standings()).extracting(Standing::correctCount).containsExactly(6, 0);
        assertThat(finished.standings()).extracting(Standing::averageAnswerMs).containsExactly(3_000L, 3_000L);

        blockingTasks.forEach(Runnable::run);
        assertThat(saved).singleElement().satisfies(result -> {
            assertThat(result.groupId()).isNull();
            assertThat(result.subjectSlugs()).containsExactly("java", "go");
            assertThat(result.questionCount()).isEqualTo(6);
            assertThat(result.standings()).extracting(Standing::displayName).containsExactly("Sam", "Inès");
        });
    }

    @Test
    void shouldRefuseToStartOnSubjectsWithoutEnoughQuestions() {
        Snapshot game =
                service.open(sam, new CodeGameSettings(List.of("vide"), 10, 20, true), null, PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());

        assertThatThrownBy(() -> liveGames.start(sam, game.id())).isInstanceOf(NotEnoughQuestionsException.class);
        assertThat(service.lookup(ines, codeOf(game)).playerCount())
                .as("la salle reste ouverte, son code vaut toujours")
                .isOne();
    }

    @Test
    void shouldLetTheHostSkipToTheReveal() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());
        liveGames.join(ines, game.id());
        liveGames.start(sam, game.id());
        wakes.clear();
        clock.set(START.plusSeconds(4));

        assertThatThrownBy(() -> liveGames.skipToReveal(ines, game.id())).isInstanceOf(HostOnlyException.class);
        Snapshot revealed = liveGames.skipToReveal(sam, game.id());

        assertThat(revealed.status()).isEqualTo(LiveGameStatus.REVEAL);
        assertThat(wakes)
                .as("la suite est programmée à la fin de la correction")
                .extracting(Wake::at)
                .containsExactly(START.plusSeconds(4 + REVEAL_SECONDS));
    }

    @Test
    void shouldForgetALobbyNobodyEverJoined() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        assertThat(wakes)
                .extracting(Wake::at)
                .containsExactly(START.plus(LiveGame.ABANDONED_AFTER), START.plus(LiveGame.LOBBY_LIFETIME));

        clock.set(START.plus(LiveGame.ABANDONED_AFTER));
        runDueWakes();

        assertThat(games.findById(game.id())).isEmpty();
        assertThat(closed).as("personne n'attendait").isEmpty();
        refusal(() -> service.lookup(ines, codeOf(game)));
    }

    @Test
    void shouldCloseALobbyThatNeverStartsAndTellThoseWhoWait() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());

        clock.set(START.plus(LiveGame.ABANDONED_AFTER));
        runDueWakes();
        assertThat(games.findById(game.id()))
                .as("une salle occupée n'est pas abandonnée")
                .isPresent();

        clock.set(START.plus(LiveGame.LOBBY_LIFETIME));
        runDueWakes();

        assertThat(games.findById(game.id())).isEmpty();
        assertThat(closed).containsExactly(game.id());
        refusal(() -> service.lookup(ines, codeOf(game)));
        // Sa place est libérée : l'hôte peut en ouvrir d'autres.
        assertThat(games.unfinishedCountHostedBy(sam.id())).isZero();
    }

    @Test
    void shouldCloseTheLobbyWhenItsLastPlayerLeavesAndHandTheHostRoleOtherwise() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());
        liveGames.join(ines, game.id());

        liveGames.leave(sam.id(), game.id());
        assertThat(liveGames.game(ines, game.id()).hostId())
                .as("l'hôte parti, quelqu'un doit pouvoir démarrer")
                .isEqualTo(ines.id());

        liveGames.leave(ines.id(), game.id());
        assertThat(games.findById(game.id())).isEmpty();
        refusal(() -> service.lookup(lina, codeOf(game)));
    }

    @Test
    void shouldKeepPlayingWhenTheHostLeavesAStartedGame() {
        Snapshot game = service.open(sam, SETTINGS, null, PlayerColor.DEFAULT);
        service.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());
        liveGames.join(ines, game.id());
        liveGames.start(sam, game.id());

        liveGames.leave(sam.id(), game.id());
        clock.set(START.plusSeconds(SETTINGS.questionSeconds()));
        runDueWakes();

        assertThat(liveGames.game(ines, game.id()).status()).isEqualTo(LiveGameStatus.REVEAL);
        // Il revient par l'identifiant de la partie : sa place l'attend, sans code.
        assertThat(liveGames.join(sam, game.id()).players()).hasSize(2);
    }

    @Test
    void shouldOpenARematchWhereTheSamePlayersAlreadyHaveTheirSeat() {
        Snapshot game = service.open(sam, new CodeGameSettings(List.of("java"), 5, 10, true), "Sam", PlayerColor.RED);
        service.join(ines, codeOf(game), "Inès", PlayerColor.GREEN);
        liveGames.join(sam, game.id());
        liveGames.join(ines, game.id());
        assertThatThrownBy(() -> service.rematch(sam, game.id())).isInstanceOf(GameNotFinishedException.class);
        playToTheEnd(game.id(), 5);
        assertThatThrownBy(() -> service.rematch(ines, game.id())).isInstanceOf(HostOnlyException.class);
        broadcast.clear();

        Snapshot next = service.rematch(sam, game.id());

        assertThat(next.id()).isNotEqualTo(game.id());
        assertThat(next.status()).isEqualTo(LiveGameStatus.LOBBY);
        assertThat(next.settings()).isEqualTo(game.settings());
        assertThat(next.code()).isNotNull().isNotEqualTo(game.code());
        // Les joueurs de la partie finie apprennent où rejouer, et y entrent sans code, avec leur pseudo.
        assertThat(broadcast).extracting(Snapshot::rematchGameId).containsExactly(next.id());
        assertThat(liveGames.join(ines, next.id()).players())
                .extracting(PlayerView::displayName, PlayerView::color)
                .containsExactly(tuple("Inès", PlayerColor.GREEN));
        assertThatThrownBy(() -> liveGames.game(lina, next.id())).isInstanceOf(LiveGameNotFoundException.class);

        assertThat(service.rematch(sam, game.id()).id())
                .as("un second appel rend la même partie")
                .isEqualTo(next.id());
    }

    private void playToTheEnd(UUID gameId, int questions) {
        liveGames.start(sam, gameId);
        for (int question = 0; question < questions; question++) {
            clock.set(clock.instant().plusSeconds(1));
            liveGames.answer(sam, gameId, question, Set.of(0));
            liveGames.answer(ines, gameId, question, Set.of(0));
            clock.set(clock.instant().plusSeconds(REVEAL_SECONDS));
            runDueWakes();
        }
        assertThat(liveGames.game(sam, gameId).status()).isEqualTo(LiveGameStatus.FINISHED);
    }

    /** Exécute les réveils arrivés à échéance, dans l'ordre, y compris ceux qu'ils programment. */
    private void runDueWakes() {
        Instant now = clock.instant();
        boolean ran = true;
        while (ran) {
            Optional<Wake> due =
                    wakes.stream().filter(wake -> !wake.at().isAfter(now)).findFirst();
            ran = due.isPresent();
            due.ifPresent(wake -> {
                wakes.remove(wake);
                wake.task().run();
            });
        }
    }

    private static GameCodeUnknownException refusal(Runnable attempt) {
        GameCodeUnknownException refusal = catchThrowableOfType(GameCodeUnknownException.class, attempt::run);
        assertThat(refusal).as("le code devait être refusé").isNotNull();
        return refusal;
    }

    private static String codeOf(Snapshot game) {
        return Objects.requireNonNull(game.code(), "partie sans code").value();
    }

    /** Le code tel qu'on l'écrit pour le lire : « 483 921 ». */
    private static String spaced(Snapshot game) {
        String code = codeOf(game);
        return code.substring(0, 3) + " " + code.substring(3);
    }

    /** Le code imposé par le test, sinon le suivant d'une suite sans doublon. */
    private GameCode nextCode() {
        String imposed = nextCodes.poll();
        return new GameCode(imposed != null ? imposed : "%06d".formatted(900_000 + drawnCodes++));
    }

    private static UserRef user() {
        return new UserRef(UUID.randomUUID(), ZoneOffset.UTC);
    }

    private record Wake(Instant at, Runnable task) {}

    private record TestLiveConfig() implements LiveConfig {
        @Override
        public int questionsPerGame() {
            return 3;
        }

        @Override
        public int minQuestions() {
            return 3;
        }

        @Override
        public int questionSeconds() {
            return 20;
        }

        @Override
        public int revealSeconds() {
            return REVEAL_SECONDS;
        }

        @Override
        public int maxOpenGames() {
            return MAX_OPEN_GAMES;
        }
    }

    private static final class MutableClock extends Clock {

        private Instant now;

        MutableClock(Instant now) {
            this.now = now;
        }

        void set(Instant instant) {
            now = instant;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    }

    /** Tous les comptes portent le même nom de profil : seul le pseudo choisi les distingue. */
    private static final class Profiles implements UserDirectory {

        static final String NAME = "Nom du profil";

        @Override
        public Map<UUID, String> displayNames(Collection<UUID> userIds) {
            Map<UUID, String> names = new LinkedHashMap<>();
            userIds.forEach(id -> names.put(id, NAME));
            return names;
        }

        @Override
        public Optional<UserRef> user(UUID userId) {
            return Optional.empty();
        }
    }

    /**
     * Trois sujets publiés : Java et Go, dix cartes à choix chacun, une par notion, et « vide », qui n'en a aucune.
     * « brouillon » n'est pas publié.
     */
    private static final class Catalogue implements CardDirectory, SubjectDirectory {

        private static final int CARDS_PER_SUBJECT = 10;

        private final Map<UUID, CardSnapshot> cards = new LinkedHashMap<>();
        private final List<ActiveCard> active = new ArrayList<>();

        Catalogue() {
            for (String subject : List.of("java", "go")) {
                for (int number = 0; number < CARDS_PER_SUBJECT; number++) {
                    UUID cardId = UUID.randomUUID();
                    active.add(new ActiveCard(cardId, subject, UUID.randomUUID(), CardType.MULTIPLE_CHOICE));
                    cards.put(
                            cardId,
                            new CardSnapshot(
                                    cardId,
                                    UUID.randomUUID(),
                                    CardType.MULTIPLE_CHOICE,
                                    subject,
                                    subject,
                                    subject + "-theme",
                                    "Thème de " + subject,
                                    "Question " + number + " de " + subject + " ?",
                                    "Parce que.",
                                    List.of(new CardChoice("Oui", true), new CardChoice("Non", false)),
                                    List.of(),
                                    null,
                                    null,
                                    null,
                                    null));
                }
            }
        }

        @Override
        public List<ActiveCard> activeCards(CardFilter filter) {
            Set<String> subjects = Objects.requireNonNull(filter.subjectSlugs());
            assertThat(filter.grading()).isEqualTo(CardFilter.Grading.CHOICES);
            return active.stream()
                    .filter(card -> subjects.contains(card.subjectSlug()))
                    .toList();
        }

        @Override
        public List<CardSnapshot> currentVersions(Collection<UUID> cardIds) {
            return cardIds.stream().map(cards::get).filter(Objects::nonNull).toList();
        }

        @Override
        public List<String> publishedSubjectSlugs() {
            return List.of("java", "go", "vide");
        }

        @Override
        public Map<String, String> publishedTitles() {
            throw new UnsupportedOperationException();
        }

        @Override
        public void requirePublished(String slug) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void requireVisible(String slug, SubjectScope scope) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<String> themeSlugs(String subjectSlug) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<CardSnapshot> currentVersions(Collection<UUID> cardIds, SubjectScope scope) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<LeveledCard> choiceCards(Collection<String> subjectSlugs, SubjectScope scope) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Map<UUID, UUID> notionsOf(Collection<UUID> cardIds) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Map<UUID, String> subjectsOf(Collection<UUID> cardIds) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<NotionInfo> notions(Collection<String> subjectSlugs) {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<ThemeCards> activeCardsByTheme() {
            throw new UnsupportedOperationException();
        }

        @Override
        public List<CardSnapshot> tourQuestions(String subjectSlug, String notionSlug) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Set<UUID> cardsOfVersionsGradedByServer(Collection<UUID> versionIds) {
            throw new UnsupportedOperationException();
        }
    }
}
