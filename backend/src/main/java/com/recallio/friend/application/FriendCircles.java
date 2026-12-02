package com.recallio.friend.application;

import com.recallio.friend.domain.DuoStreak;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.gamification.DailyActivities;
import com.recallio.gamification.DailyActivities.ActiveDay;
import com.recallio.platform.domain.PersonalData;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Ce que la série à deux et la ligue lisent d'un utilisateur et de ses amis (ADR 0081) : le nom affiché, l'aujourd'hui
 * de chacun dans son fuseau, et ses jours tenus. Rien d'autre ne sort des modules user et gamification.
 */
@ApplicationScoped
public class FriendCircles {

    /**
     * Jusqu'où remonter pour compter une série à deux : deux ans. Une série plus longue s'affiche à cette longueur.
     */
    static final int STREAK_WINDOW_DAYS = 730;

    private final UserDirectory directory;
    private final DailyActivities activities;
    private final Clock clock;

    public FriendCircles(UserDirectory directory, DailyActivities activities, Clock clock) {
        this.directory = directory;
        this.activities = activities;
        this.clock = clock;
    }

    /** L'utilisateur et ces amis, chacun avec ses jours tenus sur la fenêtre des séries. */
    public Circle of(UserRef me, Collection<UUID> friendIds) {
        Map<UUID, ZoneId> zones = new HashMap<>();
        zones.put(me.id(), me.timezone());
        for (UUID friendId : friendIds) {
            // Au plus cinquante amis : cinquante lectures par clé primaire.
            zones.put(friendId, directory.user(friendId).map(UserRef::timezone).orElse(ZoneOffset.UTC));
        }
        LocalDate myToday = today(me.timezone());
        // Jusqu'à la fin de la semaine de la ligue, et au moins jusqu'à demain : un ami à l'autre bout du monde y est
        // peut-être déjà.
        LocalDate tomorrow = myToday.plusDays(1);
        LocalDate sunday = FriendWeek.containing(myToday).sunday();
        Map<UUID, List<ActiveDay>> days = activities.between(
                zones.keySet(), myToday.minusDays(STREAK_WINDOW_DAYS), sunday.isAfter(tomorrow) ? sunday : tomorrow);
        Map<UUID, String> names = directory.displayNames(zones.keySet());

        List<Member> friends = new ArrayList<>();
        for (UUID friendId : friendIds) {
            friends.add(member(friendId, zones, names, days));
        }
        return new Circle(member(me.id(), zones, names, days), friends);
    }

    private Member member(
            UUID userId, Map<UUID, ZoneId> zones, Map<UUID, String> names, Map<UUID, List<ActiveDay>> days) {
        Set<LocalDate> held = days.getOrDefault(userId, List.of()).stream()
                .filter(ActiveDay::goalReached)
                .map(ActiveDay::day)
                .collect(Collectors.toSet());
        return new Member(
                userId,
                names.getOrDefault(userId, PersonalData.DELETED_ACCOUNT_NAME),
                today(zones.getOrDefault(userId, ZoneOffset.UTC)),
                held);
    }

    private LocalDate today(ZoneId zone) {
        return LocalDate.now(clock.withZone(zone));
    }

    public record Circle(Member me, List<Member> friends) {

        public Circle {
            friends = List.copyOf(friends);
        }

        public Member friend(UUID userId) {
            return friends.stream()
                    .filter(friend -> friend.userId().equals(userId))
                    .findFirst()
                    .orElseThrow();
        }
    }

    /**
     * @param today son aujourd'hui, dans son fuseau
     * @param heldDays les jours où il a atteint son objectif
     */
    public record Member(UUID userId, String displayName, LocalDate today, Set<LocalDate> heldDays) {

        public Member {
            heldDays = Set.copyOf(heldDays);
        }

        DuoStreak.Player player() {
            return new DuoStreak.Player(heldDays, today);
        }
    }
}
