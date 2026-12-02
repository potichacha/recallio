package com.recallio.friend.application;

import com.recallio.friend.domain.DuoQuest;
import com.recallio.friend.domain.DuoQuest.Progress;
import com.recallio.friend.domain.DuoQuestRepository;
import com.recallio.friend.domain.DuoQuestStatus;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.gamification.DailyActivities;
import com.recallio.gamification.DailyActivities.ActiveDay;
import com.recallio.gamification.DuoQuestRewards;
import com.recallio.review.TourLessons;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.jboss.logging.Logger;

/**
 * Où en est une quête à deux, et sa fin (ADR 0081). La progression ne se garde pas : la part de chacun se relit dans
 * son activité de la semaine, chacun dans son fuseau, auprès des modules qui la détiennent. Tout ce que chacun a fait
 * dans la semaine compte, même avant que la quête soit proposée ou acceptée.
 */
@ApplicationScoped
public class DuoQuestScorer {

    private static final Logger LOG = Logger.getLogger(DuoQuestScorer.class);

    private final DuoQuestRepository quests;
    private final DailyActivities activities;
    private final TourLessons lessons;
    private final DuoQuestRewards rewards;
    private final UserDirectory directory;

    public DuoQuestScorer(
            DuoQuestRepository quests,
            DailyActivities activities,
            TourLessons lessons,
            DuoQuestRewards rewards,
            UserDirectory directory) {
        this.quests = quests;
        this.activities = activities;
        this.lessons = lessons;
        this.rewards = rewards;
        this.directory = directory;
    }

    /** La part de {@code viewer} et celle de son ami. */
    @Transactional(Transactional.TxType.SUPPORTS)
    public Progress progress(DuoQuest quest, UserRef viewer) {
        UUID friendId = quest.otherThan(viewer.id());
        ZoneId friendZone = directory.user(friendId).map(UserRef::timezone).orElse(ZoneOffset.UTC);
        return new Progress(
                part(quest, viewer.id(), viewer.timezone()),
                part(quest, friendId, friendZone),
                quest.kind().target());
    }

    /**
     * Termine la quête si ses deux joueurs ont atteint l'objectif, et leur attribue son XP, une fois.
     *
     * @param actor l'un des deux joueurs : celui dont l'action vient de la faire avancer
     * @return vrai si c'est cet appel qui l'a terminée
     */
    @Transactional(Transactional.TxType.MANDATORY)
    public boolean completeIfReached(DuoQuest quest, UserRef actor, Instant at) {
        if (quest.status() != DuoQuestStatus.ACTIVE || !progress(quest, actor).reached()) {
            return false;
        }
        if (!quests.complete(quest.id(), at)) {
            return false;
        }
        rewards.award(quest.proposerId(), quest.weekStart(), quest.kind().xp(), at);
        rewards.award(quest.partnerId(), quest.weekStart(), quest.kind().xp(), at);
        LOG.infof("La quête à deux %s est terminée", quest.id());
        return true;
    }

    private int part(DuoQuest quest, UUID userId, ZoneId zone) {
        FriendWeek week = quest.week();
        return switch (quest.kind()) {
            case LESSONS ->
                (int) lessons.validatedBetween(
                        userId,
                        week.monday().atStartOfDay(zone).toInstant(),
                        week.monday().plusWeeks(1).atStartOfDay(zone).toInstant());
            case REVIEWS ->
                days(userId, week).stream().mapToInt(ActiveDay::cardsReviewed).sum();
            case HELD_DAYS ->
                (int) days(userId, week).stream().filter(ActiveDay::goalReached).count();
        };
    }

    private List<ActiveDay> days(UUID userId, FriendWeek week) {
        return activities.between(List.of(userId), week.monday(), week.sunday()).getOrDefault(userId, List.of());
    }
}
