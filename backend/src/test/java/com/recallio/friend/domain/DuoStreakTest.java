package com.recallio.friend.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.recallio.friend.domain.DuoStreak.Player;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

/** La série à deux (ADR 0081) : les jours tenus par les deux amis, chacun dans son fuseau. */
class DuoStreakTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 12, 2);

    @Test
    void shouldCountTheConsecutiveDaysHeldByBoth() {
        DuoStreak streak = DuoStreak.of(player(TODAY, 0, 1, 2, 3), player(TODAY, 0, 1, 2));

        assertThat(streak.days()).isEqualTo(3);
        assertThat(streak.meDoneToday()).isTrue();
        assertThat(streak.friendDoneToday()).isTrue();
    }

    @Test
    void shouldBeZeroWithoutACommonDay() {
        assertThat(DuoStreak.of(player(TODAY), player(TODAY)).days()).isZero();
        assertThat(DuoStreak.of(player(TODAY, 0, 1), player(TODAY)).days()).isZero();
    }

    @Test
    void shouldKeepTheStreakWhileTodayIsNotOver() {
        // Lina a fini sa leçon, pas moi : la série d'hier tient, et l'écran dit « À toi ! ».
        DuoStreak streak = DuoStreak.of(player(TODAY, 1, 2), player(TODAY, 0, 1, 2));

        assertThat(streak.days()).isEqualTo(2);
        assertThat(streak.meDoneToday()).isFalse();
        assertThat(streak.friendDoneToday()).isTrue();
    }

    @Test
    void shouldKeepTheStreakWhenNeitherHasPlayedYetToday() {
        assertThat(DuoStreak.of(player(TODAY, 1, 2, 3), player(TODAY, 1, 2, 3)).days())
                .isEqualTo(3);
    }

    @Test
    void shouldResetWhenOneOfThemMissedADay() {
        // Hier, je n'ai rien fait : les jours d'avant ne comptent plus, même si mon ami a tout tenu.
        DuoStreak streak = DuoStreak.of(player(TODAY, 0, 2, 3, 4), player(TODAY, 0, 1, 2, 3, 4));

        assertThat(streak.days()).isEqualTo(1);
    }

    @Test
    void shouldResetWhenYesterdayWasMissedAndTodayIsNotDoneYet() {
        assertThat(DuoStreak.of(player(TODAY, 2, 3), player(TODAY, 1, 2, 3)).days())
                .isZero();
    }

    @Test
    void shouldNotCountADayCoveredByAStreakFreeze() {
        // Avant-hier, mon gel de streak a sauvé ma série personnelle (ADR 0036) : ce jour n'est pas dans mes jours
        // tenus, et la série à deux repart de zéro ce jour-là. Elle ne connaît que les jours vraiment tenus.
        DuoStreak streak = DuoStreak.of(player(TODAY, 0, 1, 3, 4, 5), player(TODAY, 0, 1, 2, 3, 4, 5));

        assertThat(streak.days()).isEqualTo(2);
    }

    @Test
    void shouldLetEachOneLiveTheDayInTheirOwnTimezone() {
        // À Auckland, on est déjà demain : le jour de mon amie vient de commencer, il ne casse rien. Elle a tenu les
        // mêmes jours du calendrier que moi, à ses heures.
        LocalDate herToday = TODAY.plusDays(1);
        DuoStreak streak = DuoStreak.of(player(TODAY, 0, 1, 2), new Player(days(TODAY, 0, 1, 2), herToday));

        assertThat(streak.days()).isEqualTo(3);
        assertThat(streak.meDoneToday()).isTrue();
        assertThat(streak.friendDoneToday()).isFalse();
    }

    @Test
    void shouldWaitForTheOneWhoseDayIsStillRunning() {
        // Mon amie d'Auckland a tenu son aujourd'hui, qui est mon demain ; moi, je n'ai pas encore tenu le mien, qui
        // est fini pour elle et qu'elle a tenu. Rien n'est cassé : deux jours communs, et mon jour reste à faire.
        LocalDate herToday = TODAY.plusDays(1);
        DuoStreak streak = DuoStreak.of(player(TODAY, 1, 2), new Player(days(herToday, 0, 1, 2, 3), herToday));

        assertThat(streak.days()).isEqualTo(2);
        assertThat(streak.meDoneToday()).isFalse();
        assertThat(streak.friendDoneToday()).isTrue();
    }

    @Test
    void shouldBreakWhenTheFriendMissedADayThatIsOverForThem() {
        // Pour mon amie, mon aujourd'hui est déjà hier, et elle ne l'a pas tenu : la série est cassée, quoi que je
        // fasse encore aujourd'hui.
        LocalDate herToday = TODAY.plusDays(1);
        DuoStreak streak = DuoStreak.of(player(TODAY, 0, 1, 2), new Player(days(TODAY, 1, 2), herToday));

        assertThat(streak.days()).isZero();
    }

    private static Player player(LocalDate today, int... daysAgo) {
        return new Player(days(today, daysAgo), today);
    }

    private static Set<LocalDate> days(LocalDate from, int... daysAgo) {
        return Arrays.stream(daysAgo).mapToObj(from::minusDays).collect(Collectors.toSet());
    }
}
