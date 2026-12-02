package com.recallio.friend.domain;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Set;
import java.util.stream.IntStream;

/**
 * Une semaine du lundi au dimanche, celle de la ligue et de la quête à deux (ADR 0081) : la même que celle du classement
 * des groupes (ADR 0018). Ses jours sont des jours du calendrier, que chacun vit dans son fuseau.
 */
public record FriendWeek(LocalDate monday) {

    public static final int DAYS = DayOfWeek.values().length;

    public FriendWeek {
        if (monday.getDayOfWeek() != DayOfWeek.MONDAY) {
            throw new IllegalArgumentException("Une semaine commence un lundi : " + monday);
        }
    }

    public static FriendWeek containing(LocalDate day) {
        return new FriendWeek(day.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)));
    }

    public LocalDate sunday() {
        return monday.plusDays(DAYS - 1L);
    }

    /** Vrai si la semaine est finie ce jour-là. */
    public boolean isOverOn(LocalDate today) {
        return today.isAfter(sunday());
    }

    /** Les jours qu'il reste ce jour-là, lui compris : 7 avant la semaine, 0 après. */
    public int daysLeftOn(LocalDate today) {
        long left = ChronoUnit.DAYS.between(today, sunday()) + 1;
        return (int) Math.clamp(left, 0, DAYS);
    }

    /** Du lundi au dimanche, vrai pour chaque jour qui est parmi {@code heldDays}. */
    public List<Boolean> held(Set<LocalDate> heldDays) {
        return IntStream.range(0, DAYS)
                .mapToObj(offset -> heldDays.contains(monday.plusDays(offset)))
                .toList();
    }
}
