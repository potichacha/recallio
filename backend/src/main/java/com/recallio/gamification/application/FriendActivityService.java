package com.recallio.gamification.application;

import com.recallio.gamification.DailyActivities;
import com.recallio.gamification.DuoQuestRewards;
import com.recallio.gamification.domain.ActivityRepository;
import com.recallio.gamification.domain.XpLedger;
import com.recallio.gamification.domain.XpLedger.XpEntry;
import com.recallio.gamification.domain.XpReason;
import com.recallio.platform.domain.IdGenerator;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Ce que le module des amis demande à celui-ci (ADR 0081) : l'activité quotidienne de plusieurs comptes, et l'XP d'une
 * quête à deux, écrite dans le registre comme celle d'une quête (ADR 0040).
 */
@ApplicationScoped
public class FriendActivityService implements DailyActivities, DuoQuestRewards {

    private final ActivityRepository activity;
    private final XpLedger ledger;
    private final IdGenerator idGenerator;

    public FriendActivityService(ActivityRepository activity, XpLedger ledger, IdGenerator idGenerator) {
        this.activity = activity;
        this.ledger = ledger;
        this.idGenerator = idGenerator;
    }

    @Override
    @Transactional(Transactional.TxType.SUPPORTS)
    public Map<UUID, List<ActiveDay>> between(Collection<UUID> userIds, LocalDate from, LocalDate to) {
        return activity.between(userIds, from, to).entrySet().stream()
                .collect(Collectors.toMap(
                        Map.Entry::getKey,
                        entry -> entry.getValue().stream()
                                .map(day -> new ActiveDay(day.day(), day.cardsReviewed(), day.goalReached()))
                                .toList()));
    }

    @Override
    @Transactional(Transactional.TxType.MANDATORY)
    public void award(UUID userId, LocalDate weekStart, int xp, Instant completedAt) {
        ledger.append(new XpEntry(
                idGenerator.newId(), userId, xp, XpReason.QUEST, null, sourceId(userId, weekStart), completedAt));
    }

    /** La source ne porte que le compte et la semaine : le registre ne compte qu'une quête à deux par semaine. */
    static UUID sourceId(UUID userId, LocalDate weekStart) {
        return UUID.nameUUIDFromBytes(("duo-quest:" + userId + ":" + weekStart).getBytes(StandardCharsets.UTF_8));
    }
}
