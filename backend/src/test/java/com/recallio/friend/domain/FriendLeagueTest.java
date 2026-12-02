package com.recallio.friend.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.recallio.friend.domain.FriendLeague.Player;
import com.recallio.friend.domain.FriendLeague.Standing;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

/** La ligue de la semaine (ADR 0081) : les jours tenus, et rien d'autre. */
class FriendLeagueTest {

    @Test
    void shouldRankOnHeldDays() {
        List<Standing> standings = FriendLeague.rank(List.of(player("Malo", 3), player("Inès", 7), player("Lina", 6)));

        assertThat(standings).extracting(Standing::rank).containsExactly(1, 2, 3);
        assertThat(standings)
                .extracting(standing -> standing.player().displayName())
                .containsExactly("Inès", "Lina", "Malo");
        assertThat(standings)
                .extracting(standing -> standing.player().heldDays())
                .containsExactly(7, 6, 3);
    }

    @Test
    void shouldShareTheRankBetweenPlayersWithTheSameDays() {
        // La planche : Inès 7, Lina 6, puis deux joueurs à 5, puis Malo à 3.
        List<Standing> standings = FriendLeague.rank(List.of(
                player("Sacha", 5), player("Malo", 3), player("Hugo", 5), player("Inès", 7), player("Lina", 6)));

        assertThat(standings).extracting(Standing::rank).containsExactly(1, 2, 3, 3, 5);
        // Entre ex æquo, l'ordre des noms : il ne dit rien de qui a fait le plus.
        assertThat(standings)
                .extracting(standing -> standing.player().displayName())
                .containsExactly("Inès", "Lina", "Hugo", "Sacha", "Malo");
    }

    @Test
    void shouldRankEveryoneFirstWhenNobodyHeldADay() {
        List<Standing> standings = FriendLeague.rank(List.of(player("b", 0), player("A", 0)));

        assertThat(standings).extracting(Standing::rank).containsExactly(1, 1);
        assertThat(standings)
                .extracting(standing -> standing.player().displayName())
                .containsExactly("A", "b");
    }

    @Test
    void shouldCountTheHeldDaysOfTheWeek() {
        Player player = new Player(UUID.randomUUID(), "Lina", List.of(true, true, true, false, true, true, true));

        assertThat(player.heldDays()).isEqualTo(6);
    }

    private static Player player(String name, int heldDays) {
        return new Player(
                UUID.randomUUID(),
                name,
                IntStream.range(0, FriendWeek.DAYS)
                        .mapToObj(day -> day < heldDays)
                        .toList());
    }
}
