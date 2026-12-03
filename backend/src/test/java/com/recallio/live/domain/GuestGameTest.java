package com.recallio.live.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.tuple;

import com.recallio.live.domain.LiveExceptions.HostOnlyException;
import com.recallio.live.domain.LiveExceptions.InvalidGuestNameException;
import com.recallio.live.domain.LiveExceptions.LiveGameFullException;
import com.recallio.live.domain.LiveGame.PlayerView;
import com.recallio.live.domain.LiveGame.Seat;
import com.recallio.live.domain.LiveGame.Standing;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/**
 * Ce qu'un invité ajoute à une partie à code (ADR 0082) : une place sans compte, prouvée par un jeton qui ne vaut que
 * là, un pseudo validé et unique, jamais le rôle d'hôte, et un résultat qui ne garde rien de lui.
 */
class GuestGameTest {

    private static final Instant NOW = Instant.parse("2026-12-02T18:00:00Z");
    private static final CodeGameSettings OPEN = new CodeGameSettings(List.of("java", "go"), 10, 20, true, true);
    private static final CodeGameSettings ACCOUNTS_ONLY = new CodeGameSettings(List.of("java"), 10, 20, true, false);
    private static final LiveTiming TIMING = new LiveTiming(Duration.ofSeconds(20), Duration.ofSeconds(5));

    private final UUID host = UUID.randomUUID();
    private final UUID ines = UUID.randomUUID();
    private final UUID guest = UUID.randomUUID();
    private final GuestToken token = token(1);
    private final LiveGame game = codeGame("483921", OPEN);

    @Test
    void shouldBeOpenToGuestsUnlessTheHostSaysOtherwise() {
        assertThat(new CodeGameSettings(List.of("java"), 10, 20, true).guestsAllowed())
                .as("« Pas besoin de compte » : ouverte par défaut")
                .isTrue();
        assertThat(OPEN.withHostPlaying().guestsAllowed()).isTrue();
        assertThat(ACCOUNTS_ONLY.withHostPlaying().guestsAllowed()).isFalse();
    }

    @Test
    void shouldSeatAGuestWhoIsMarkedAsOneAmongThePlayers() {
        assertThat(game.admitGuest(guest, "Zoé", PlayerColor.ORANGE, token, NOW))
                .isPresent();
        game.join(host, "", NOW);
        game.join(guest, "ignoré", NOW);

        assertThat(game.isGuest(guest)).isTrue();
        assertThat(game.isGuest(host)).isFalse();
        assertThat(game.snapshot().players())
                .extracting(PlayerView::displayName, PlayerView::color, PlayerView::host, PlayerView::guest)
                .containsExactly(
                        tuple("Sam", PlayerColor.VIOLET, true, false), tuple("Zoé", PlayerColor.ORANGE, false, true));
    }

    @Test
    void shouldRefuseAGuestInAGameKeptForAccountsAStartedOneAndAGroupGame() {
        LiveGame accountsOnly = codeGame("111111", ACCOUNTS_ONLY);
        LiveGame groupGame = new LiveGame(UUID.randomUUID(), UUID.randomUUID(), "java", host, NOW);
        LiveGame started = codeGame("222222", OPEN);
        started.join(host, "", NOW);
        started.start(host, questions(1), TIMING, NOW);

        for (LiveGame closed : List.of(accountsOnly, groupGame, started)) {
            assertThat(closed.acceptsGuests()).isFalse();
            assertThat(closed.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW))
                    .isEmpty();
            assertThat(closed.isGuest(guest)).isFalse();
            assertThat(closed.guestHolding(token.value(), NOW)).isEmpty();
        }
        // Un compte, lui, entre toujours dans la partie réservée aux comptes.
        assertThat(accountsOnly.admit(ines, "Inès", PlayerColor.GREEN)).isPresent();
    }

    @Test
    void shouldStopAdmittingGuestsOnceTheHostClosesTheGameToThemAndKeepThoseAlreadySeated() {
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);

        game.updateSettings(host, ACCOUNTS_ONLY, NOW);

        assertThat(game.admitGuest(UUID.randomUUID(), "Max", PlayerColor.DEFAULT, token(2), NOW))
                .isEmpty();
        assertThat(game.guestHolding(token.value(), NOW)).contains(guest);
    }

    @Test
    void shouldMakeTheNameOfAGuestUniqueInTheGame() {
        game.admit(ines, "Inès", PlayerColor.GREEN);
        game.admitGuest(guest, "sam", PlayerColor.DEFAULT, token, NOW);
        UUID second = UUID.randomUUID();
        game.admitGuest(second, "SAM", PlayerColor.DEFAULT, token(2), NOW);
        UUID third = UUID.randomUUID();
        game.admitGuest(third, "Inès", PlayerColor.DEFAULT, token(3), NOW);
        UUID longName = UUID.randomUUID();
        UUID sameLongName = UUID.randomUUID();
        String thirty = "A".repeat(GuestName.MAX_LENGTH);
        game.admitGuest(longName, thirty, PlayerColor.DEFAULT, token(4), NOW);
        game.admitGuest(sameLongName, thirty, PlayerColor.DEFAULT, token(5), NOW);
        List.of(guest, second, third, longName, sameLongName).forEach(id -> game.join(id, "", NOW));

        assertThat(game.snapshot().players())
                .extracting(PlayerView::displayName)
                .as("personne ne prend le nom de l'hôte ni celui d'un autre joueur, à la casse près")
                .containsExactly("sam 2", "SAM 3", "Inès 2", thirty, "A".repeat(GuestName.MAX_LENGTH - 2) + " 2");
    }

    @Test
    void shouldCountGuestsAmongTheSeats() {
        for (int seat = 1; seat < LiveGame.MAX_PLAYERS; seat++) {
            game.admitGuest(UUID.randomUUID(), "Invité " + seat, PlayerColor.DEFAULT, token(seat), NOW);
        }

        assertThatThrownBy(() -> game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token(99), NOW))
                .isInstanceOf(LiveGameFullException.class);
        assertThatThrownBy(() -> game.admit(ines, "Inès", PlayerColor.DEFAULT))
                .isInstanceOf(LiveGameFullException.class);
    }

    @Test
    void shouldRecogniseAGuestByHisTokenInHisGameOnlyAndUntilItExpires() {
        LiveGame other = codeGame("111111", OPEN);
        UUID otherGuest = UUID.randomUUID();
        GuestToken otherToken = token(2);
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        other.admitGuest(otherGuest, "Max", PlayerColor.DEFAULT, otherToken, NOW);

        assertThat(game.guestHolding(token.value(), NOW)).contains(guest);
        assertThat(other.guestHolding(otherToken.value(), NOW)).contains(otherGuest);
        assertThat(game.guestHolding(otherToken.value(), NOW))
                .as("le jeton d'une autre partie ne vaut rien ici")
                .isEmpty();
        assertThat(other.guestHolding(token.value(), NOW)).isEmpty();
        assertThat(game.guestHolding(token(3).value(), NOW))
                .as("un jeton inventé")
                .isEmpty();
        assertThat(game.guestHolding("", NOW)).isEmpty();
        assertThat(game.guestHolding(token.digest(), NOW))
                .as("l'empreinte gardée par la partie n'ouvre rien")
                .isEmpty();

        Instant justBefore = NOW.plus(GuestToken.LIFETIME).minusMillis(1);
        assertThat(game.guestHolding(token.value(), justBefore)).contains(guest);
        assertThat(game.guestHolding(token.value(), NOW.plus(GuestToken.LIFETIME)))
                .as("un jeton expiré")
                .isEmpty();
    }

    @Test
    void shouldNeverLetAGuestHost() {
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        game.join(host, "", NOW);
        game.join(guest, "", NOW);

        assertThatThrownBy(() -> game.start(guest, questions(1), TIMING, NOW)).isInstanceOf(HostOnlyException.class);
        assertThatThrownBy(() -> game.updateSettings(guest, ACCOUNTS_ONLY, NOW)).isInstanceOf(HostOnlyException.class);
        game.start(host, questions(1), TIMING, NOW);
        assertThatThrownBy(() -> game.skipToReveal(guest, NOW)).isInstanceOf(HostOnlyException.class);
        game.advance(NOW.plusSeconds(20));
        game.advance(NOW.plusSeconds(25));
        assertThatThrownBy(() -> game.rematch(guest, _ -> false, UUID::randomUUID))
                .isInstanceOf(HostOnlyException.class);
    }

    @Test
    void shouldHandTheHostRoleToTheFirstAccountAndSkipTheGuests() {
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        game.admit(ines, "Inès", PlayerColor.GREEN);
        game.join(host, "", NOW);
        game.join(guest, "", NOW.plusSeconds(1));
        game.join(ines, "", NOW.plusSeconds(2));

        game.leave(host, NOW.plusSeconds(3));

        assertThat(game.snapshot().hostId())
                .as("l'invité est arrivé avant Inès, mais ne devient pas l'hôte")
                .isEqualTo(ines);
        assertThat(game.isLeftToGuests()).isFalse();
    }

    @Test
    void shouldBeLeftToGuestsWhenTheHostLeavesNoAccountBehind() {
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        game.join(host, "", NOW);
        game.join(guest, "", NOW);
        assertThat(game.isLeftToGuests()).isFalse();

        game.leave(host, NOW.plusSeconds(1));

        assertThat(game.isLeftToGuests()).isTrue();
        assertThat(game.snapshot().hostId()).as("le rôle ne passe à personne").isEqualTo(host);
        assertThat(game.isEmpty()).isFalse();
    }

    @Test
    void shouldBeLeftToGuestsWhenAPresentingHostLeavesNoAccountBehind() {
        LiveGame presented = codeGame("111111", new CodeGameSettings(List.of("java"), 10, 20, false, true));
        presented.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        presented.join(host, "", NOW);
        presented.join(guest, "", NOW);

        presented.leave(host, NOW.plusSeconds(1));

        assertThat(presented.isLeftToGuests()).isTrue();
    }

    @Test
    void shouldGoOnWithoutItsHostOnceStartedEvenWithOnlyGuestsLeft() {
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        game.join(host, "", NOW);
        game.join(guest, "", NOW);
        game.start(host, questions(1), TIMING, NOW);

        game.leave(host, NOW.plusSeconds(1));

        assertThat(game.isLeftToGuests())
                .as("une fois démarrée, le serveur seul la fait avancer")
                .isFalse();
        assertThat(game.answer(guest, 0, Set.of(0), NOW.plusSeconds(2)).status())
                .isEqualTo(LiveGameStatus.REVEAL);
    }

    @Test
    void shouldKeepTheLineOfAGuestInTheResultWithoutHisName() {
        game.admitGuest(guest, "Zoé Martin", PlayerColor.ORANGE, token, NOW);
        game.join(host, "", NOW);
        game.join(guest, "", NOW);
        game.start(host, questions(1), TIMING, NOW);
        game.answer(guest, 0, Set.of(0), NOW.plusSeconds(1));
        game.answer(host, 0, Set.of(1), NOW.plusSeconds(2));
        game.advance(NOW.plusSeconds(7));

        // À l'écran, le temps de la partie, l'invité porte son pseudo.
        assertThat(game.snapshot().standings())
                .extracting(Standing::rank, Standing::displayName, Standing::guest)
                .containsExactly(tuple(1, "Zoé Martin", true), tuple(2, "Sam", false));
        // Dans le résultat conservé, sa ligne reste, pour que Sam soit bien deuxième sur deux, mais pas son pseudo.
        assertThat(game.result().standings())
                .extracting(Standing::rank, Standing::userId, Standing::displayName, Standing::guest)
                .containsExactly(tuple(1, guest, LiveGame.GUEST_RESULT_NAME, true), tuple(2, host, "Sam", false));
        assertThat(game.result().hostId()).isEqualTo(host);
    }

    @Test
    void shouldNotInviteGuestsToTheRematch() {
        game.admitGuest(guest, "Zoé", PlayerColor.DEFAULT, token, NOW);
        game.admit(ines, "Inès", PlayerColor.GREEN);

        assertThat(game.seats().keySet())
                .as("le jeton d'un invité ne vaut que pour une partie : il n'a pas de place dans la suivante")
                .containsExactly(host, ines);
        assertThat(game.hasSeat(guest)).isTrue();
    }

    @Test
    void shouldValidateTheNameOfAGuest() {
        assertThat(GuestName.parse("  Zoé  ")).isEqualTo("Zoé");
        assertThat(GuestName.parse("Jean-Luc  d'Été 2")).isEqualTo("Jean-Luc d'Été 2");
        assertThat(GuestName.parse("李雷")).isEqualTo("李雷");
        assertThat(GuestName.parse("x".repeat(GuestName.MAX_LENGTH))).hasSize(GuestName.MAX_LENGTH);

        for (String refused : new String[] {
            "",
            "   ",
            "\t\n",
            "x".repeat(GuestName.MAX_LENGTH + 1),
            "<b>Sam</b>",
            "Sam\u0000",
            "-Sam",
            "Sam 🎉",
            "a/b",
            "Sam;",
        }) {
            assertThatThrownBy(() -> GuestName.parse(refused))
                    .as("« %s »", refused)
                    .isInstanceOf(InvalidGuestNameException.class);
        }
        assertThatThrownBy(() -> GuestName.parse(null)).isInstanceOf(InvalidGuestNameException.class);
    }

    @Test
    void shouldDrawTokensThatFitAHeaderAndNeverPrintThem() {
        GuestToken drawn = token(7);

        assertThat(drawn.value()).hasSize(GuestToken.LENGTH).matches("[A-Za-z0-9_-]+");
        assertThat(drawn.digest()).hasSize(64).isNotEqualTo(drawn.value()).isEqualTo(token(7).digest());
        assertThat(drawn.digest()).isNotEqualTo(token(8).digest());
        assertThat(drawn.toString()).doesNotContain(drawn.value());
        assertThatThrownBy(() -> GuestToken.of(new byte[GuestToken.SECRET_BYTES - 1]))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GuestToken("court")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldCountAnonymousFailuresInOneWindowWithItsOwnLimit() {
        JoinAttempts attempts = JoinAttempts.first(NOW);
        for (int failure = 1; failure < JoinAttempts.MAX_ANONYMOUS_FAILURES; failure++) {
            assertThat(attempts.isBlockedAt(NOW, JoinAttempts.MAX_ANONYMOUS_FAILURES))
                    .isFalse();
            attempts = attempts.afterFailureAt(NOW);
        }

        assertThat(attempts.isBlockedAt(NOW, JoinAttempts.MAX_ANONYMOUS_FAILURES))
                .isTrue();
        assertThat(attempts.isBlockedAt(NOW.plus(JoinAttempts.WINDOW), JoinAttempts.MAX_ANONYMOUS_FAILURES))
                .isFalse();
    }

    private LiveGame codeGame(String code, CodeGameSettings settings) {
        return LiveGame.withCode(
                UUID.randomUUID(),
                new GameCode(code),
                settings,
                host,
                Map.of(host, new Seat("Sam", PlayerColor.VIOLET)),
                NOW);
    }

    /** Un jeton reconnaissable : le même numéro donne le même jeton. */
    private static GuestToken token(int number) {
        byte[] secret = new byte[GuestToken.SECRET_BYTES];
        secret[0] = (byte) number;
        secret[1] = (byte) (number >> 8);
        return GuestToken.of(secret);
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
