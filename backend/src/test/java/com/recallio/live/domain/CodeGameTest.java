package com.recallio.live.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.recallio.live.domain.LiveExceptions.GameNotFinishedException;
import com.recallio.live.domain.LiveExceptions.HostOnlyException;
import com.recallio.live.domain.LiveExceptions.LiveGameFullException;
import com.recallio.live.domain.LiveExceptions.LiveGameStartedException;
import com.recallio.live.domain.LiveExceptions.NoPlayersException;
import com.recallio.live.domain.LiveExceptions.NotACodeGameException;
import com.recallio.live.domain.LiveExceptions.NotInGameException;
import com.recallio.live.domain.LiveExceptions.RoundClosedException;
import com.recallio.live.domain.LiveGame.PlayerView;
import com.recallio.live.domain.LiveGame.Round;
import com.recallio.live.domain.LiveGame.Seat;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGame.Standing;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** Ce qu'une partie à code ajoute à une partie live (ADR 0080) : le code, les places, les réglages, l'hôte, la fin. */
class CodeGameTest {

    private static final Instant NOW = Instant.parse("2026-12-02T18:00:00Z");
    private static final GameCode CODE = new GameCode("483921");
    private static final CodeGameSettings SETTINGS = new CodeGameSettings(List.of("java", "go"), 10, 20, true);
    private static final LiveTiming TIMING = new LiveTiming(Duration.ofSeconds(20), Duration.ofSeconds(5));

    private final UUID host = UUID.randomUUID();
    private final UUID ines = UUID.randomUUID();
    private final UUID lina = UUID.randomUUID();
    private final LiveGame game = codeGame(SETTINGS);

    @Test
    void shouldCarryItsCodeSubjectsAndSettingsWhileInTheLobby() {
        Snapshot lobby = game.snapshot();

        assertThat(game.isCodeGame()).isTrue();
        assertThat(lobby.groupId()).isNull();
        assertThat(lobby.code()).isEqualTo(CODE);
        assertThat(lobby.subjectSlugs()).containsExactly("java", "go");
        assertThat(lobby.subjectSlug()).isEqualTo("java");
        assertThat(lobby.settings()).isEqualTo(SETTINGS);
        assertThat(game.hostName()).isEqualTo("Sam");
    }

    @Test
    void shouldStopGivingItsCodeOnceStarted() {
        game.join(host, "ignoré", NOW);

        Snapshot started = game.start(host, questions(1), TIMING, NOW);

        assertThat(started.code()).isNull();
        assertThat(game.openCode()).isNull();
        assertThat(game.code()).as("le code tiré reste connu, pour le rendre").isEqualTo(CODE);
        assertThat(game.admit(ines, "Inès", PlayerColor.GREEN))
                .as("une partie commencée ne se rejoint plus par son code")
                .isEmpty();
        assertThat(game.hasSeat(ines)).isFalse();
    }

    @Test
    void shouldSeatAPlayerWithTheNameAndColorChosenWhenJoining() {
        game.admit(ines, "Inès", PlayerColor.GREEN);
        assertThat(game.hasSeat(ines)).isTrue();
        assertThat(game.snapshot().players())
                .as("une place n'est pas une connexion")
                .isEmpty();

        // Le nom donné à la connexion ne compte pas : celui de la place l'emporte.
        Snapshot connected = game.join(ines, "Autre nom", NOW);

        assertThat(connected.players())
                .extracting(PlayerView::displayName, PlayerView::color)
                .containsExactly(tuple("Inès", PlayerColor.GREEN));
    }

    @Test
    void shouldUpdateNameAndColorWhenJoiningAgain() {
        game.admit(ines, "Inès", PlayerColor.GREEN);
        game.join(ines, "", NOW);

        Snapshot renamed = game.admit(ines, "Inès B.", PlayerColor.RED).orElseThrow();

        assertThat(renamed.players()).extracting(PlayerView::displayName).containsExactly("Inès B.");
        assertThat(renamed.players()).extracting(PlayerView::color).containsExactly(PlayerColor.RED);
        assertThat(renamed.standings()).extracting(Standing::displayName).containsExactly("Inès B.");
    }

    @Test
    void shouldRefuseANewSeatOnceTheGameIsFullButLetASeatedPlayerBack() {
        for (int player = 1; player < LiveGame.MAX_PLAYERS; player++) {
            game.admit(UUID.randomUUID(), "Joueur " + player, PlayerColor.BLUE);
        }

        assertThatThrownBy(() -> game.admit(UUID.randomUUID(), "Un de trop", PlayerColor.BLUE))
                .isInstanceOf(LiveGameFullException.class);
        assertThat(game.admit(host, "Sam", PlayerColor.NIGHT)).isPresent();
    }

    @Test
    void shouldKeepASeatWhenItsPlayerDisconnectsSoThatHeCanComeBack() {
        seatAndConnect(ines, "Inès");
        game.join(host, "", NOW);
        game.start(host, questions(2), TIMING, NOW);

        game.leave(ines, NOW.plusSeconds(1));
        assertThat(game.hasSeat(ines)).isTrue();
        Snapshot back = game.join(ines, "", NOW.plusSeconds(2));

        assertThat(back.players()).extracting(PlayerView::displayName).containsExactly("Sam", "Inès");
        assertThat(back.status()).isEqualTo(LiveGameStatus.QUESTION);
    }

    @Test
    void shouldLetOnlyTheHostChangeTheSettingsAndOnlyBeforeTheStart() {
        seatAndConnect(ines, "Inès");
        game.join(host, "", NOW);
        var updated = new CodeGameSettings(List.of("sql"), 15, 30, true);

        assertThatThrownBy(() -> game.updateSettings(ines, updated, NOW)).isInstanceOf(HostOnlyException.class);

        Snapshot changed = game.updateSettings(host, updated, NOW);
        assertThat(changed.settings()).isEqualTo(updated);
        assertThat(changed.subjectSlugs()).containsExactly("sql");

        game.start(host, questions(1), TIMING, NOW);
        assertThatThrownBy(() -> game.updateSettings(host, SETTINGS, NOW)).isInstanceOf(LiveGameStartedException.class);
    }

    @Test
    void shouldRefuseSettingsAndRematchOnAGroupGame() {
        var groupGame = new LiveGame(UUID.randomUUID(), UUID.randomUUID(), "go", host, NOW);

        assertThat(groupGame.isCodeGame()).isFalse();
        assertThat(groupGame.snapshot().code()).isNull();
        assertThat(groupGame.snapshot().settings()).isNull();
        assertThat(groupGame.snapshot().subjectSlugs()).containsExactly("go");
        assertThatThrownBy(() -> groupGame.updateSettings(host, SETTINGS, NOW))
                .isInstanceOf(NotACodeGameException.class);
        assertThatThrownBy(() -> groupGame.rematch(host, _ -> true, UUID::randomUUID))
                .isInstanceOf(NotACodeGameException.class);
        assertThat(groupGame.admit(ines, "Inès", PlayerColor.GREEN)).isEmpty();
    }

    @Test
    void shouldKeepAPresentingHostOutOfThePlayersAndTheStandings() {
        LiveGame presented = codeGame(new CodeGameSettings(List.of("java"), 10, 20, false));
        presented.join(host, "", NOW);

        assertThat(presented.snapshot().players()).isEmpty();
        assertThat(presented.isEmpty()).as("l'hôte qui présente est bien là").isFalse();
        assertThatThrownBy(() -> presented.start(host, questions(1), TIMING, NOW))
                .isInstanceOf(NoPlayersException.class);

        presented.admit(ines, "Inès", PlayerColor.GREEN);
        presented.join(ines, "", NOW);
        presented.start(host, questions(1), TIMING, NOW);
        assertThatThrownBy(() -> presented.answer(host, 0, Set.of(0), NOW.plusSeconds(1)))
                .isInstanceOf(NotInGameException.class);

        // La seule joueuse a répondu : la correction n'attend pas l'hôte, qui ne joue pas.
        Snapshot revealed = presented.answer(ines, 0, Set.of(0), NOW.plusSeconds(2));
        assertThat(revealed.status()).isEqualTo(LiveGameStatus.REVEAL);
        assertThat(revealed.standings()).extracting(Standing::displayName).containsExactly("Inès");

        presented.leave(host, NOW.plusSeconds(3));
        assertThat(presented.isEmpty()).isFalse();
        presented.leave(ines, NOW.plusSeconds(3));
        assertThat(presented.isEmpty()).isTrue();
    }

    @Test
    void shouldMoveTheHostBetweenPlayingAndPresentingWithHisConnections() {
        game.join(host, "", NOW);
        game.join(host, "", NOW);
        seatAndConnect(ines, "Inès");

        Snapshot presenting = game.updateSettings(host, new CodeGameSettings(List.of("java"), 10, 20, false), NOW);
        assertThat(presenting.players()).extracting(PlayerView::displayName).containsExactly("Inès");
        assertThat(presenting.standings()).extracting(Standing::displayName).containsExactly("Inès");

        // Ses deux connexions l'ont suivi : en fermer une ne le fait pas partir.
        game.leave(host, NOW);
        assertThat(game.snapshot().hostId()).isEqualTo(host);

        Snapshot playing = game.updateSettings(host, new CodeGameSettings(List.of("java"), 10, 20, true), NOW);
        assertThat(playing.players()).extracting(PlayerView::displayName).containsExactlyInAnyOrder("Inès", "Sam");
        assertThat(playing.players()).filteredOn(PlayerView::host).hasSize(1);
    }

    @Test
    void shouldHandThePresentingHostRoleToAPlayerWhoThenPlays() {
        LiveGame presented = codeGame(new CodeGameSettings(List.of("java"), 10, 20, false));
        presented.join(host, "", NOW);
        presented.admit(ines, "Inès", PlayerColor.GREEN);
        presented.join(ines, "", NOW);

        Snapshot afterLeave = presented.leave(host, NOW);

        assertThat(afterLeave.hostId()).isEqualTo(ines);
        assertThat(Objects.requireNonNull(afterLeave.settings()).hostPlays()).isTrue();
        assertThat(afterLeave.players()).extracting(PlayerView::host).containsExactly(true);
    }

    @Test
    void shouldLetTheHostSkipToTheRevealWithoutWaitingForTheTimer() {
        seatAndConnect(ines, "Inès");
        game.join(host, "", NOW);
        assertThatThrownBy(() -> game.skipToReveal(host, NOW)).isInstanceOf(RoundClosedException.class);
        game.start(host, questions(2), TIMING, NOW);
        game.answer(ines, 0, Set.of(0), NOW.plusSeconds(4));

        assertThatThrownBy(() -> game.skipToReveal(ines, NOW.plusSeconds(5))).isInstanceOf(HostOnlyException.class);
        Snapshot revealed = game.skipToReveal(host, NOW.plusSeconds(5));

        assertThat(revealed.status()).isEqualTo(LiveGameStatus.REVEAL);
        assertThat(game.phaseEndsAt()).isEqualTo(NOW.plusSeconds(10));
        // Qui n'avait pas répondu ne marque rien.
        assertThat(revealed.standings()).extracting(Standing::displayName).containsExactly("Inès", "Sam");
        assertThat(revealed.standings()).extracting(Standing::lastPoints).containsExactly(900, 0);
        assertThatThrownBy(() -> game.skipToReveal(host, NOW.plusSeconds(6))).isInstanceOf(RoundClosedException.class);
    }

    @Test
    void shouldTellAfterEachAnswerWhatThePlayerEarnedAndHowTheRanksMoved() {
        seatAndConnect(ines, "Inès");
        seatAndConnect(lina, "Lina");
        game.join(host, "", NOW);
        game.start(host, questions(2), TIMING, NOW);

        // Question 1 : Inès juste en 4 s, Sam juste en 10 s, Lina fausse en 2 s.
        game.answer(ines, 0, Set.of(0), NOW.plusSeconds(4));
        game.answer(lina, 0, Set.of(1), NOW.plusSeconds(2));
        Snapshot first = game.answer(host, 0, Set.of(0), NOW.plusSeconds(10));

        assertThat(first.status()).isEqualTo(LiveGameStatus.REVEAL);
        assertThat(first.standings()).extracting(Standing::displayName).containsExactly("Inès", "Sam", "Lina");
        assertThat(first.standings()).extracting(Standing::lastPoints).containsExactly(900, 750, 0);
        assertThat(first.standings())
                .as("500 pour la réponse, le reste pour la rapidité")
                .extracting(Standing::lastSpeedPoints)
                .containsExactly(400, 250, 0);
        assertThat(first.standings()).extracting(Standing::lastAnswerMs).containsExactly(4_000L, 10_000L, 2_000L);
        assertThat(first.standings())
                .as("avant la deuxième correction, pas de place d'avant")
                .extracting(Standing::previousRank)
                .containsOnlyNulls();
        Round round = Objects.requireNonNull(first.round());
        assertThat(round.choiceCounts()).as("deux « Juste », un « Faux »").containsExactly(2, 1);
        assertThat(round.correctCount()).isEqualTo(2);

        // Question 2 : Sam juste en 2 s, Lina juste en 12 s, Inès ne répond pas.
        game.advance(NOW.plusSeconds(15));
        game.answer(host, 1, Set.of(0), NOW.plusSeconds(17));
        game.answer(lina, 1, Set.of(0), NOW.plusSeconds(27));
        game.advance(NOW.plusSeconds(35));
        Snapshot second = game.snapshot();

        assertThat(second.standings()).extracting(Standing::displayName).containsExactly("Sam", "Inès", "Lina");
        assertThat(second.standings()).extracting(Standing::score).containsExactly(1_700, 900, 700);
        assertThat(second.standings()).extracting(Standing::rank).containsExactly(1, 2, 3);
        assertThat(second.standings()).extracting(Standing::previousRank).containsExactly(2, 1, 3);
        assertThat(second.standings()).extracting(Standing::lastAnswerMs).containsExactly(2_000L, null, 12_000L);
        assertThat(second.standings()).extracting(Standing::lastSpeedPoints).containsExactly(450, 0, 200);
        assertThat(second.standings())
                .as("la moyenne ne compte que les réponses données")
                .extracting(Standing::averageAnswerMs)
                .containsExactly(6_000L, 4_000L, 7_000L);
        assertThat(second.standings())
                .extracting(Standing::color)
                .containsExactly(PlayerColor.VIOLET, PlayerColor.GREEN, PlayerColor.GREEN);
    }

    @Test
    void shouldGiveNoAnswerTimeToAPlayerWhoNeverAnswered() {
        seatAndConnect(ines, "Inès");
        game.join(host, "", NOW);
        game.start(host, questions(1), TIMING, NOW);
        game.advance(NOW.plusSeconds(20));

        assertThat(game.snapshot().standings())
                .extracting(Standing::averageAnswerMs)
                .containsOnlyNulls();
        assertThat(game.snapshot().standings())
                .extracting(Standing::lastAnswerMs)
                .containsOnlyNulls();
    }

    @Test
    void shouldKeepAllItsSubjectsAndNoGroupInItsResult() {
        game.join(host, "", NOW);
        game.start(host, questions(1), TIMING, NOW);
        game.answer(host, 0, Set.of(0), NOW.plusSeconds(1));
        game.advance(NOW.plusSeconds(6));

        LiveGameResult result = game.result();

        assertThat(result.groupId()).isNull();
        assertThat(result.subjectSlugs()).containsExactly("java", "go");
        assertThat(result.subjectSlug()).isEqualTo("java");
        assertThat(result.standings()).extracting(Standing::displayName).containsExactly("Sam");
    }

    @Test
    void shouldOpenTheRematchOnlyOnceAndOnlyForTheHostOfAFinishedGame() {
        seatAndConnect(ines, "Inès");
        game.join(host, "", NOW);
        AtomicInteger opened = new AtomicInteger();
        UUID next = UUID.randomUUID();

        assertThatThrownBy(() -> game.rematch(host, _ -> true, UUID::randomUUID))
                .isInstanceOf(GameNotFinishedException.class);
        finishInOneQuestion();
        assertThatThrownBy(() -> game.rematch(ines, _ -> true, UUID::randomUUID))
                .isInstanceOf(HostOnlyException.class);

        assertThat(game.rematch(host, _ -> true, () -> counted(opened, next))).isEqualTo(next);
        assertThat(game.rematch(host, _ -> true, () -> counted(opened, UUID.randomUUID())))
                .as("un second appel rend la même partie")
                .isEqualTo(next);
        assertThat(opened).hasValue(1);
        assertThat(game.snapshot().rematchGameId()).isEqualTo(next);
        assertThat(game.seats().keySet()).as("les mêmes joueurs").containsExactlyInAnyOrder(host, ines);

        // La partie suivante a fermé entre-temps : on en ouvre une autre.
        UUID another = UUID.randomUUID();
        assertThat(game.rematch(host, _ -> false, () -> counted(opened, another)))
                .isEqualTo(another);
    }

    @Test
    void shouldCloseALobbyThatNeverStartsEvenWithPlayersInIt() {
        game.join(host, "", NOW);
        Instant deadline = game.lobbyDeadline();

        assertThat(deadline).isEqualTo(NOW.plus(LiveGame.LOBBY_LIFETIME));
        assertThat(game.isExpiredAt(deadline.minusSeconds(1))).isFalse();
        assertThat(game.isExpiredAt(deadline)).isTrue();
    }

    @Test
    void shouldNotCloseAStartedGameAtTheLobbyDeadline() {
        game.join(host, "", NOW);
        game.start(host, questions(1), TIMING, NOW.plus(LiveGame.LOBBY_LIFETIME).minusSeconds(1));

        assertThat(game.isExpiredAt(game.lobbyDeadline())).isFalse();
    }

    @Test
    void shouldNeverCloseAGroupLobbyThatHasPlayers() {
        var groupGame = new LiveGame(UUID.randomUUID(), UUID.randomUUID(), "go", host, NOW);
        groupGame.join(host, "Alice", NOW);

        assertThat(groupGame.isExpiredAt(NOW.plus(LiveGame.LOBBY_LIFETIME).plusSeconds(3600)))
                .isFalse();
    }

    @Test
    void shouldCountOnlyUnfinishedGamesAgainstTheirHost() {
        game.join(host, "", NOW);
        assertThat(game.isUnfinishedAndHostedBy(host)).isTrue();
        assertThat(game.isUnfinishedAndHostedBy(ines)).isFalse();

        finishInOneQuestion();

        assertThat(game.isUnfinishedAndHostedBy(host)).isFalse();
    }

    @Test
    void shouldRequireTheHostToHaveASeat() {
        assertThatThrownBy(() -> LiveGame.withCode(UUID.randomUUID(), CODE, SETTINGS, host, Map.of(), NOW))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private static UUID counted(AtomicInteger opened, UUID id) {
        opened.incrementAndGet();
        return id;
    }

    private void finishInOneQuestion() {
        game.start(host, questions(1), TIMING, NOW);
        game.advance(NOW.plusSeconds(20));
        game.advance(NOW.plusSeconds(25));
        assertThat(game.snapshot().status()).isEqualTo(LiveGameStatus.FINISHED);
    }

    private void seatAndConnect(UUID userId, String name) {
        game.admit(userId, name, PlayerColor.GREEN);
        game.join(userId, "", NOW);
    }

    private LiveGame codeGame(CodeGameSettings settings) {
        return LiveGame.withCode(
                UUID.randomUUID(), CODE, settings, host, Map.of(host, new Seat("Sam", PlayerColor.VIOLET)), NOW);
    }

    private static List<LiveQuestion> questions(int count) {
        return IntStream.range(0, count)
                .mapToObj(index -> new LiveQuestion(
                        UUID.randomUUID(),
                        "Question " + index + " ?",
                        List.of("Juste", "Faux"),
                        Set.of(0),
                        "Parce que.",
                        "java",
                        "Collections"))
                .toList();
    }
}
