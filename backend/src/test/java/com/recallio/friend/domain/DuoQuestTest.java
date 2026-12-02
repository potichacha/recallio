package com.recallio.friend.domain;

import static org.assertj.core.api.Assertions.assertThat;

import com.recallio.friend.domain.DuoQuest.Progress;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

/** La quête à deux (ADR 0081). */
class DuoQuestTest {

    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");
    private static final UUID ME = UUID.randomUUID();
    private static final UUID FRIEND = UUID.randomUUID();
    private static final Friendship FRIENDSHIP = new Friendship(UUID.randomUUID(), ME, FRIEND, NOW);

    @Test
    void shouldBeProposedForTheWeekOfTheOneWhoProposes() {
        DuoQuest quest = proposed();

        assertThat(quest.weekStart()).isEqualTo(LocalDate.of(2026, 11, 30));
        assertThat(quest.week().sunday()).isEqualTo(LocalDate.of(2026, 12, 6));
        assertThat(quest.proposerId()).isEqualTo(ME);
        assertThat(quest.partnerId()).isEqualTo(FRIEND);
        assertThat(quest.friendshipId()).isEqualTo(FRIENDSHIP.id());
        assertThat(quest.status()).isEqualTo(DuoQuestStatus.PROPOSED);
    }

    @Test
    void shouldGoFromProposedToActiveToCompleted() {
        DuoQuest quest = proposed();

        assertThat(with(quest, NOW, null).status()).isEqualTo(DuoQuestStatus.ACTIVE);
        assertThat(with(quest, NOW, NOW).status()).isEqualTo(DuoQuestStatus.COMPLETED);
    }

    @Test
    void shouldKnowItsTwoPlayers() {
        DuoQuest quest = proposed();

        assertThat(quest.involves(ME)).isTrue();
        assertThat(quest.involves(FRIEND)).isTrue();
        assertThat(quest.involves(UUID.randomUUID())).isFalse();
        assertThat(quest.otherThan(ME)).isEqualTo(FRIEND);
        assertThat(quest.otherThan(FRIEND)).isEqualTo(ME);
    }

    @Test
    void shouldAddBothPartsUpToTheTarget() {
        // La planche : 18 leçons sur 30.
        Progress halfway = new Progress(11, 7, 30);
        assertThat(halfway.total()).isEqualTo(18);
        assertThat(halfway.reached()).isFalse();

        Progress exactly = new Progress(30, 0, 30);
        assertThat(exactly.total()).isEqualTo(30);
        assertThat(exactly.reached()).isTrue();

        // Au-delà de l'objectif, le total est plafonné ; les parts de chacun restent ce qu'elles sont.
        Progress beyond = new Progress(25, 20, 30);
        assertThat(beyond.total()).isEqualTo(30);
        assertThat(beyond.mine()).isEqualTo(25);
        assertThat(beyond.reached()).isTrue();
    }

    @Test
    void shouldNeverAskForSpeed() {
        // Une quête se mesure en leçons, en cartes ou en jours : chacune a un objectif et une XP positifs.
        for (DuoQuestKind kind : DuoQuestKind.values()) {
            assertThat(kind.target()).as(kind.name()).isPositive();
            assertThat(kind.xp()).as(kind.name()).isPositive();
        }
        // Deux amis ont quatorze jours à eux deux dans une semaine.
        assertThat(DuoQuestKind.HELD_DAYS.target()).isLessThanOrEqualTo(2 * FriendWeek.DAYS);
    }

    private static DuoQuest proposed() {
        return DuoQuest.propose(UUID.randomUUID(), FRIENDSHIP, DuoQuestKind.LESSONS, LocalDate.of(2026, 12, 2), NOW);
    }

    private static DuoQuest with(DuoQuest quest, Instant acceptedAt, @Nullable Instant completedAt) {
        return new DuoQuest(
                quest.id(),
                quest.friendshipId(),
                quest.proposerId(),
                quest.partnerId(),
                quest.kind(),
                quest.weekStart(),
                quest.proposedAt(),
                acceptedAt,
                completedAt);
    }
}
