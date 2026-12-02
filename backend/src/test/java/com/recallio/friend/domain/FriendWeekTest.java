package com.recallio.friend.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.LocalDate;
import java.util.Set;
import org.junit.jupiter.api.Test;

class FriendWeekTest {

    private static final LocalDate MONDAY = LocalDate.of(2026, 11, 30);
    private static final FriendWeek WEEK = new FriendWeek(MONDAY);

    @Test
    void shouldRunFromMondayToSunday() {
        assertThat(FriendWeek.containing(LocalDate.of(2026, 12, 2))).isEqualTo(WEEK);
        assertThat(FriendWeek.containing(MONDAY)).isEqualTo(WEEK);
        assertThat(FriendWeek.containing(LocalDate.of(2026, 12, 6))).isEqualTo(WEEK);
        assertThat(WEEK.sunday()).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThatThrownBy(() -> new FriendWeek(MONDAY.plusDays(1))).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldCountTheDaysLeftTodayIncluded() {
        assertThat(WEEK.daysLeftOn(MONDAY)).isEqualTo(7);
        assertThat(WEEK.daysLeftOn(LocalDate.of(2026, 12, 4))).isEqualTo(3);
        assertThat(WEEK.daysLeftOn(WEEK.sunday())).isEqualTo(1);
        assertThat(WEEK.daysLeftOn(WEEK.sunday().plusDays(1))).isZero();
        // Pour un ami à l'ouest, la semaine de la quête n'a pas encore commencé : il l'a tout entière devant lui.
        assertThat(WEEK.daysLeftOn(MONDAY.minusDays(1))).isEqualTo(7);
    }

    @Test
    void shouldBeOverAfterItsSunday() {
        assertThat(WEEK.isOverOn(WEEK.sunday())).isFalse();
        assertThat(WEEK.isOverOn(WEEK.sunday().plusDays(1))).isTrue();
    }

    @Test
    void shouldTellWhichDaysOfTheWeekAreHeld() {
        Set<LocalDate> held = Set.of(MONDAY, MONDAY.plusDays(2), MONDAY.minusDays(1), MONDAY.plusDays(7));

        assertThat(WEEK.held(held)).containsExactly(true, false, true, false, false, false, false);
    }
}
