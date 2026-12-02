package com.recallio.friend.application;

import com.recallio.friend.domain.DuoQuestKind;
import com.recallio.friend.domain.DuoQuestRepository;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.review.CardReviewed;
import com.recallio.review.TourNotionValidated;
import com.recallio.user.UserRef;
import jakarta.annotation.Priority;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import jakarta.interceptor.Interceptor;
import jakarta.transaction.Transactional;
import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.Set;

/**
 * Termine la quête à deux d'un utilisateur quand ce qu'il vient de faire lui fait atteindre l'objectif (ADR 0081).
 * Observateur synchrone, exécuté dans la transaction de l'événement, comme les quêtes de l'ADR 0040. Sur une révision,
 * il passe après le module gamification, dont il lit le compte du jour.
 */
@ApplicationScoped
public class DuoQuestTracker {

    /** Après {@code ActivityRecorder} (priorité par défaut) et {@code AchievementTracker}. */
    private static final int AFTER_GAMIFICATION = Interceptor.Priority.APPLICATION + 700;

    private static final Set<DuoQuestKind> ON_REVIEW = EnumSet.of(DuoQuestKind.REVIEWS, DuoQuestKind.HELD_DAYS);
    private static final Set<DuoQuestKind> ON_LESSON = EnumSet.of(DuoQuestKind.LESSONS);

    private final DuoQuestRepository quests;
    private final DuoQuestScorer scorer;

    public DuoQuestTracker(DuoQuestRepository quests, DuoQuestScorer scorer) {
        this.quests = quests;
        this.scorer = scorer;
    }

    @Transactional(Transactional.TxType.MANDATORY)
    void onCardReviewed(@Observes @Priority(AFTER_GAMIFICATION) CardReviewed event) {
        check(event.user(), event.reviewedAt(), ON_REVIEW);
    }

    @Transactional(Transactional.TxType.MANDATORY)
    void onTourNotionValidated(@Observes TourNotionValidated event) {
        check(event.user(), event.validatedAt(), ON_LESSON);
    }

    /** Une lecture par clé primaire quand l'utilisateur n'a pas de quête en cours : le cas de presque toutes les révisions. */
    private void check(UserRef user, Instant at, Set<DuoQuestKind> kinds) {
        LocalDate day = LocalDate.ofInstant(at, user.timezone());
        quests.running(user.id(), FriendWeek.containing(day).monday())
                .filter(quest -> kinds.contains(quest.kind()))
                .ifPresent(quest -> scorer.completeIfReached(quest, user, at));
    }
}
