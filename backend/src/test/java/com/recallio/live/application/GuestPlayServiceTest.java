package com.recallio.live.application;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.assertj.core.api.Assertions.tuple;

import com.recallio.content.CardChoice;
import com.recallio.content.CardDirectory;
import com.recallio.content.CardDirectory.ActiveCard;
import com.recallio.content.CardDirectory.CardSnapshot;
import com.recallio.content.CardType;
import com.recallio.content.SubjectDirectory;
import com.recallio.live.application.CodeGameService.Lookup;
import com.recallio.live.application.GuestPlayService.GuestSeat;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.GuestToken;
import com.recallio.live.domain.JoinAttempts;
import com.recallio.live.domain.LiveExceptions.GameCodeUnknownException;
import com.recallio.live.domain.LiveExceptions.InvalidGuestNameException;
import com.recallio.live.domain.LiveExceptions.LiveGameFullException;
import com.recallio.live.domain.LiveExceptions.LiveGameNotFoundException;
import com.recallio.live.domain.LiveExceptions.TooManyGuestAttemptsException;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.PlayerView;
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
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import org.junit.jupiter.api.Test;

/**
 * Jouer sans compte (ADR 0082), sans base ni réseau : ce qu'un invité atteint, ce que vaut son jeton, les bornes d'une
 * route ouverte à tous, le départ de l'hôte, la revanche et le résultat conservé. L'horloge et les minuteurs sont pilotés
 * par le test.
 */
class GuestPlayServiceTest {

    private static final Instant START = Instant.parse("2026-12-02T18:00:00Z");
    private static final CodeGameSettings OPEN = new CodeGameSettings(List.of("java"), 5, 30, true, true);
    private static final CodeGameSettings ACCOUNTS_ONLY = new CodeGameSettings(List.of("java"), 5, 30, true, false);
    private static final int REVEAL_SECONDS = 5;
    private static final String UNKNOWN_CODE = "000001";

    private final MutableClock clock = new MutableClock(START);
    private final List<Wake> wakes = new ArrayList<>();
    private final List<LiveGameResult> saved = new ArrayList<>();
    private final List<Snapshot> broadcast = new ArrayList<>();
    private final List<UUID> closed = new ArrayList<>();
    private int drawnCodes;
    private int drawnTokens;
    private int guestsJoined;
    private final InMemoryLiveGameRepository games = new InMemoryLiveGameRepository();
    private final InMemoryJoinAttemptRepository attempts = new InMemoryJoinAttemptRepository();
    private final LiveConfig liveConfig = new TestLiveConfig();
    private final LiveMetrics metrics = new LiveMetrics() {
        @Override
        public void gameStarted() {}

        @Override
        public void gameFinished() {}

        @Override
        public void answerReceived() {}

        @Override
        public void guestJoined() {
            guestsJoined++;
        }
    };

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
            new LiveQuestionDraw(cards(), liveConfig),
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
                    task.run();
                }
            },
            metrics,
            // Une partie à code n'a pas de groupe : le module group n'est jamais consulté, pour un invité non plus.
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

    private final CodeGameService codeGames = new CodeGameService(
            games,
            liveGames,
            attempts,
            () -> new GameCode("%06d".formatted(900_000 + drawnCodes++)),
            subjects(),
            new Profiles(),
            UUID::randomUUID,
            metrics,
            liveConfig,
            () -> 3,
            clock);

    private final GuestPlayService service =
            new GuestPlayService(games, liveGames, attempts, this::nextToken, UUID::randomUUID, metrics, clock);

    private final UserRef sam = user();
    private final UserRef ines = user();

    @Test
    void shouldShowAGuestWhatACodeOpensThenSeatHimWithATokenOfHisOwn() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.NIGHT);
        liveGames.join(sam, game.id());

        assertThat(service.lookup(spaced(game))).isEqualTo(new Lookup("Sam", List.of("java"), 1));
        GuestSeat seat = service.join(spaced(game), "  Zoé ", PlayerColor.ORANGE);

        assertThat(seat.game().id()).isEqualTo(game.id());
        assertThat(seat.guest().gameId()).isEqualTo(game.id());
        assertThat(seat.token().value()).hasSize(GuestToken.LENGTH);
        assertThat(guestsJoined).isOne();
        assertThat(service.guest(game.id(), seat.token().value())).contains(seat.guest());
        assertThat(service.connect(seat.guest()).players())
                .extracting(PlayerView::displayName, PlayerView::color, PlayerView::host, PlayerView::guest)
                .containsExactly(
                        tuple("Sam", PlayerColor.NIGHT, true, false), tuple("Zoé", PlayerColor.ORANGE, false, true));
        assertThat(service.game(seat.guest()).players()).hasSize(2);
        assertThat(broadcast.getLast().players())
                .as("la salle voit l'invité arriver")
                .hasSize(2);
    }

    @Test
    void shouldGiveEveryGuestHisOwnSeatAndAUniqueName() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);

        GuestSeat first = service.join(codeOf(game), "Sam", PlayerColor.DEFAULT);
        GuestSeat second = service.join(codeOf(game), "Sam", PlayerColor.DEFAULT);
        service.connect(first.guest());
        service.connect(second.guest());

        assertThat(first.guest().id()).isNotEqualTo(second.guest().id());
        assertThat(first.token()).isNotEqualTo(second.token());
        assertThat(service.game(first.guest()).players())
                .extracting(PlayerView::displayName)
                .containsExactly("Sam 2", "Sam 3");
    }

    @Test
    void shouldRefuseATokenFromAnotherGameAnInventedOneAndAnExpiredOne() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        Snapshot other = codeGames.open(ines, OPEN, "Inès", PlayerColor.DEFAULT);
        GuestSeat seat = service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT);
        GuestSeat otherSeat = service.join(codeOf(other), "Max", PlayerColor.DEFAULT);
        String token = seat.token().value();

        assertThat(service.guest(other.id(), token))
                .as("le jeton d'une partie ne vaut rien sur une autre")
                .isEmpty();
        assertThat(service.guest(game.id(), otherSeat.token().value())).isEmpty();
        assertThat(service.guest(UUID.randomUUID(), token))
                .as("partie inconnue")
                .isEmpty();
        assertThat(service.guest(game.id(), nextToken().value()))
                .as("jeton inventé")
                .isEmpty();
        for (String malformed : new String[] {
            "", "x", token + "x", token.substring(1), seat.token().digest()
        }) {
            assertThat(service.guest(game.id(), malformed)).isEmpty();
        }
        assertThat(service.guest(game.id(), null)).isEmpty();

        clock.set(START.plus(GuestToken.LIFETIME));
        assertThat(service.guest(game.id(), token)).as("jeton expiré").isEmpty();
    }

    @Test
    void shouldForgetTheTokenWithItsGame() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        GuestSeat seat = service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT);
        service.connect(seat.guest());

        // Le dernier connecté s'en va : la partie ferme, le jeton meurt avec elle.
        liveGames.leave(seat.guest().id(), game.id());

        assertThat(service.guest(game.id(), seat.token().value())).isEmpty();
        assertThatThrownBy(() -> service.game(seat.guest())).isInstanceOf(LiveGameNotFoundException.class);
        assertThatThrownBy(() -> service.connect(seat.guest())).isInstanceOf(LiveGameNotFoundException.class);
        assertThatThrownBy(() -> service.answer(seat.guest(), 0, Set.of(0)))
                .isInstanceOf(LiveGameNotFoundException.class);
    }

    @Test
    void shouldAnswerAGuestTheSameForAnUnknownCodeAndForAGameKeptForAccounts() {
        Snapshot accountsOnly = codeGames.open(sam, ACCOUNTS_ONLY, "Sam", PlayerColor.DEFAULT);
        Snapshot started = codeGames.open(ines, OPEN, "Inès", PlayerColor.DEFAULT);
        String startedCode = codeOf(started);
        liveGames.join(ines, started.id());
        liveGames.start(ines, started.id());

        List<GameCodeUnknownException> refusals = List.of(
                refusal(() -> service.lookup(UNKNOWN_CODE)),
                refusal(() -> service.lookup("pas un code")),
                refusal(() -> service.lookup(codeOf(accountsOnly))),
                refusal(() -> service.lookup(startedCode)),
                refusal(() -> service.join(UNKNOWN_CODE, "Zoé", PlayerColor.DEFAULT)),
                refusal(() -> service.join(codeOf(accountsOnly), "Zoé", PlayerColor.DEFAULT)),
                refusal(() -> service.join(startedCode, "Zoé", PlayerColor.DEFAULT)));

        assertThat(refusals).extracting(GameCodeUnknownException::code).containsOnly(GameCodeUnknownException.CODE);
        assertThat(refusals)
                .extracting(GameCodeUnknownException::detail)
                .containsOnly(refusals.getFirst().detail());
        assertThat(games.findById(accountsOnly.id()).orElseThrow().seats()).hasSize(1);
        // Un compte, lui, la trouve et la rejoint.
        assertThat(codeGames.lookup(ines, codeOf(accountsOnly)).hostName()).isEqualTo("Sam");
        assertThat(codeGames
                        .join(ines, codeOf(accountsOnly), "Inès", PlayerColor.DEFAULT)
                        .id())
                .isEqualTo(accountsOnly.id());
    }

    @Test
    void shouldRefuseAGuestOnceTheHostClosesTheGameToGuests() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        GuestSeat seated = service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT);

        codeGames.updateSettings(sam, game.id(), ACCOUNTS_ONLY);

        refusal(() -> service.lookup(codeOf(game)));
        refusal(() -> service.join(codeOf(game), "Max", PlayerColor.DEFAULT));
        assertThat(service.guest(game.id(), seated.token().value()))
                .as("qui était déjà entré garde sa place")
                .contains(seated.guest());
    }

    @Test
    void shouldValidateTheNameBeforeLookingAtTheCode() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);

        for (String refused : new String[] {null, "", "  ", "<script>", "x".repeat(31)}) {
            assertThatThrownBy(() -> service.join(codeOf(game), refused, PlayerColor.DEFAULT))
                    .isInstanceOf(InvalidGuestNameException.class);
            assertThatThrownBy(() -> service.join(UNKNOWN_CODE, refused, PlayerColor.DEFAULT))
                    .as("la même réponse, que le code soit bon ou non")
                    .isInstanceOf(InvalidGuestNameException.class);
        }
        assertThat(games.findById(game.id()).orElseThrow().snapshot().players()).isEmpty();
        assertThat(attempts.isAnonymousBlocked(START)).isFalse();
    }

    @Test
    void shouldCloseTheDoorToAllGuestsAfterTooManyWrongCodesAndLeaveAccountsAlone() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        for (int failure = 0; failure < JoinAttempts.MAX_ANONYMOUS_FAILURES; failure++) {
            // Les deux routes comptent, comme pour un compte.
            if (failure % 2 == 0) {
                refusal(() -> service.lookup(UNKNOWN_CODE));
            } else {
                refusal(() -> service.join(UNKNOWN_CODE, "Zoé", PlayerColor.DEFAULT));
            }
        }

        // Même le bon code est refusé : sinon la limite n'arrêterait rien.
        assertThatThrownBy(() -> service.lookup(codeOf(game))).isInstanceOf(TooManyGuestAttemptsException.class);
        assertThatThrownBy(() -> service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT))
                .isInstanceOf(TooManyGuestAttemptsException.class);
        // Les comptes ont leur propre limite : ils entrent toujours.
        assertThat(codeGames
                        .join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT)
                        .id())
                .isEqualTo(game.id());

        // La fenêtre finie, les invités entrent de nouveau.
        clock.set(START.plus(JoinAttempts.WINDOW));
        assertThat(service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT).game().id())
                .isEqualTo(game.id());
    }

    @Test
    void shouldNotCountARightCodeNorTheWrongCodesOfAnAccount() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        for (int attempt = 0; attempt < JoinAttempts.MAX_ANONYMOUS_FAILURES + 5; attempt++) {
            service.lookup(codeOf(game));
        }
        for (int failure = 0; failure < JoinAttempts.MAX_FAILURES; failure++) {
            refusal(() -> codeGames.lookup(ines, UNKNOWN_CODE));
        }

        assertThat(service.lookup(codeOf(game)).hostName()).isEqualTo("Sam");
    }

    @Test
    void shouldRefuseOneGuestTooMany() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        for (int seat = 1; seat < LiveGame.MAX_PLAYERS; seat++) {
            service.join(codeOf(game), "Invité", PlayerColor.DEFAULT);
        }

        assertThatThrownBy(() -> service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT))
                .isInstanceOf(LiveGameFullException.class);
    }

    @Test
    void shouldCloseTheLobbyWhenItsHostLeavesOnlyGuestsBehind() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        GuestSeat seat = service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());
        service.connect(seat.guest());

        liveGames.leave(sam.id(), game.id());

        assertThat(closed).as("les connexions des invités sont fermées").containsExactly(game.id());
        assertThat(games.findById(game.id())).isEmpty();
        assertThat(service.guest(game.id(), seat.token().value())).isEmpty();
        refusal(() -> service.lookup(codeOf(game)));
        // Fermer les connexions fait partir l'invité à son tour : sans effet sur une partie déjà fermée.
        liveGames.leave(seat.guest().id(), game.id());
        assertThat(closed).hasSize(1);
    }

    @Test
    void shouldHandTheLobbyToAnAccountRatherThanToAGuestWhoCameFirst() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        GuestSeat seat = service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT);
        codeGames.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());
        service.connect(seat.guest());
        liveGames.join(ines, game.id());

        liveGames.leave(sam.id(), game.id());

        assertThat(closed).isEmpty();
        assertThat(service.game(seat.guest()).hostId()).isEqualTo(ines.id());
    }

    @Test
    void shouldPlayWithAccountsUpToTheStandingsAndKeepNothingOfTheGuestButHisLine() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        GuestSeat seat = service.join(codeOf(game), "Zoé Martin", PlayerColor.ORANGE);
        liveGames.join(sam, game.id());
        service.connect(seat.guest());
        liveGames.start(sam, game.id());

        for (int question = 0; question < OPEN.questionCount(); question++) {
            clock.set(clock.instant().plusSeconds(1));
            service.answer(seat.guest(), question, Set.of(0));
            liveGames.answer(sam, game.id(), question, Set.of(1));
            clock.set(clock.instant().plusSeconds(REVEAL_SECONDS));
            runDueWakes();
        }

        Snapshot finished = service.game(seat.guest());
        assertThat(finished.status()).isEqualTo(LiveGameStatus.FINISHED);
        assertThat(finished.standings())
                .extracting(Standing::rank, Standing::displayName, Standing::correctCount, Standing::guest)
                .containsExactly(tuple(1, "Zoé Martin", 5, true), tuple(2, "Sam", 0, false));
        assertThat(saved)
                .singleElement()
                .satisfies(result -> assertThat(result.standings())
                        .extracting(Standing::rank, Standing::userId, Standing::displayName, Standing::guest)
                        .containsExactly(
                                tuple(1, seat.guest().id(), LiveGame.GUEST_RESULT_NAME, true),
                                tuple(2, sam.id(), "Sam", false)));
    }

    @Test
    void shouldLeaveTheGuestOutOfTheRematchWhichHeJoinsWithItsNewCode() {
        Snapshot game = codeGames.open(sam, OPEN, "Sam", PlayerColor.DEFAULT);
        GuestSeat seat = service.join(codeOf(game), "Zoé", PlayerColor.DEFAULT);
        codeGames.join(ines, codeOf(game), "Inès", PlayerColor.DEFAULT);
        liveGames.join(sam, game.id());
        liveGames.join(ines, game.id());
        service.connect(seat.guest());
        liveGames.start(sam, game.id());
        for (int question = 0; question < OPEN.questionCount(); question++) {
            clock.set(clock.instant().plusSeconds(OPEN.questionSeconds()));
            runDueWakes();
            clock.set(clock.instant().plusSeconds(REVEAL_SECONDS));
            runDueWakes();
        }

        Snapshot next = codeGames.rematch(sam, game.id());

        assertThat(service.game(seat.guest()).rematchGameId())
                .as("l'invité apprend qu'une autre partie s'ouvre")
                .isEqualTo(next.id());
        LiveGame nextGame = games.findById(next.id()).orElseThrow();
        assertThat(nextGame.seats().keySet()).containsExactly(sam.id(), ines.id());
        assertThat(nextGame.hasSeat(seat.guest().id())).isFalse();
        assertThat(service.guest(next.id(), seat.token().value()))
                .as("son jeton ne vaut que pour la partie finie")
                .isEmpty();
        // Il y entre comme dans la première : par le code, avec un nouveau jeton.
        GuestSeat again = service.join(codeOf(next), "Zoé", PlayerColor.DEFAULT);
        assertThat(again.token()).isNotEqualTo(seat.token());
        assertThat(service.guest(next.id(), again.token().value())).contains(again.guest());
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

    /** Des jetons tous différents, sans hasard. */
    private GuestToken nextToken() {
        byte[] secret = new byte[GuestToken.SECRET_BYTES];
        int number = ++drawnTokens;
        secret[0] = (byte) number;
        secret[1] = (byte) (number >> 8);
        return GuestToken.of(secret);
    }

    private static UserRef user() {
        return new UserRef(UUID.randomUUID(), ZoneOffset.UTC);
    }

    /** Le sujet « java », publié, et ses dix cartes à choix, dont le premier choix est le bon. */
    private static CardDirectory cards() {
        Map<UUID, CardSnapshot> cards = new LinkedHashMap<>();
        List<ActiveCard> active = new ArrayList<>();
        for (int number = 0; number < 10; number++) {
            UUID cardId = UUID.randomUUID();
            active.add(new ActiveCard(cardId, "java", UUID.randomUUID(), CardType.MULTIPLE_CHOICE));
            cards.put(
                    cardId,
                    new CardSnapshot(
                            cardId,
                            UUID.randomUUID(),
                            CardType.MULTIPLE_CHOICE,
                            "java",
                            "java",
                            "java-theme",
                            "Thème de java",
                            "Question " + number + " ?",
                            "Parce que.",
                            List.of(new CardChoice("Oui", true), new CardChoice("Non", false)),
                            List.of(),
                            null,
                            null,
                            null,
                            null));
        }
        return only(
                CardDirectory.class,
                Map.of(
                        "activeCards",
                        _ -> active,
                        "currentVersions",
                        arguments -> ((Collection<?>) arguments[0])
                                .stream()
                                        .map(cards::get)
                                        .filter(Objects::nonNull)
                                        .toList()));
    }

    private static SubjectDirectory subjects() {
        return only(SubjectDirectory.class, Map.of("publishedSubjectSlugs", _ -> List.of("java")));
    }

    /** Un port dont seules ces méthodes répondent : les autres n'ont pas à être appelées ici. */
    private static <T> T only(Class<T> port, Map<String, Function<Object[], Object>> answers) {
        return port.cast(Proxy.newProxyInstance(
                port.getClassLoader(), new Class<?>[] {port}, (_, method, arguments) -> {
                    Function<Object[], Object> answer = answers.get(method.getName());
                    if (answer == null || (arguments != null && arguments.length > 1)) {
                        throw new UnsupportedOperationException(method.getName());
                    }
                    return answer.apply(arguments == null ? new Object[0] : arguments);
                }));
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
            return 5;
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

        @Override
        public Map<UUID, String> displayNames(Collection<UUID> userIds) {
            Map<UUID, String> names = new LinkedHashMap<>();
            userIds.forEach(id -> names.put(id, "Nom du profil"));
            return names;
        }

        @Override
        public Optional<UserRef> user(UUID userId) {
            return Optional.empty();
        }
    }
}
