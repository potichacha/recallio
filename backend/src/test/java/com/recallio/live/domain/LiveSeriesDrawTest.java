package com.recallio.live.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.recallio.live.domain.LiveSeriesDraw.Candidate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Random;
import java.util.UUID;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;

class LiveSeriesDrawTest {

    private final Map<UUID, Candidate> byCard = new HashMap<>();

    @Test
    void shouldShareTheQuestionsEquallyBetweenSubjects() {
        List<Candidate> pool = new ArrayList<>();
        pool.addAll(subject("java", 30, 1));
        pool.addAll(subject("go", 30, 1));
        pool.addAll(subject("sql", 30, 1));

        for (long seed = 0; seed < 20; seed++) {
            List<UUID> series = LiveSeriesDraw.pick(pool, 10, new Random(seed));

            assertThat(series).hasSize(10).doesNotHaveDuplicates();
            // Dix questions pour trois sujets : 4, 3 et 3.
            assertThat(countBySubject(series).values()).containsExactlyInAnyOrder(4L, 3L, 3L);
        }
    }

    @Test
    void shouldAlternateSubjectsFromOneQuestionToTheNext() {
        List<Candidate> pool = new ArrayList<>();
        pool.addAll(subject("java", 10, 1));
        pool.addAll(subject("go", 10, 1));

        List<UUID> series = LiveSeriesDraw.pick(pool, 6, new Random(3));

        List<String> subjects =
                series.stream().map(card -> candidate(card).subjectSlug()).toList();
        for (int index = 1; index < subjects.size(); index++) {
            assertThat(subjects.get(index)).isNotEqualTo(subjects.get(index - 1));
        }
    }

    @Test
    void shouldLetTheOtherSubjectsFillInForOneThatRunsOut() {
        List<Candidate> pool = new ArrayList<>();
        pool.addAll(subject("java", 20, 1));
        pool.addAll(subject("quiz", 2, 1));

        List<UUID> series = LiveSeriesDraw.pick(pool, 10, new Random(1));

        assertThat(countBySubject(series)).containsEntry("quiz", 2L).containsEntry("java", 8L);
    }

    @Test
    void shouldTakeOneCardPerNotionWhileNotionsRemain() {
        // Cinq notions de quatre cartes : cinq questions, cinq notions différentes.
        List<Candidate> pool = subject("java", 5, 4);

        for (long seed = 0; seed < 20; seed++) {
            List<UUID> series = LiveSeriesDraw.pick(pool, 5, new Random(seed));

            assertThat(series.stream().map(card -> candidate(card).notionId())).doesNotHaveDuplicates();
        }
    }

    @Test
    void shouldComeBackToANotionOnlyOnceEveryNotionHasGivenACard() {
        List<Candidate> pool = subject("java", 3, 2);

        List<UUID> series = LiveSeriesDraw.pick(pool, 6, new Random(5));

        assertThat(series).hasSize(6).doesNotHaveDuplicates();
        assertThat(series.subList(0, 3).stream().map(card -> candidate(card).notionId()))
                .doesNotHaveDuplicates();
    }

    @Test
    void shouldTreatACardWithoutNotionAsItsOwn() {
        List<Candidate> pool = new ArrayList<>();
        for (int card = 0; card < 4; card++) {
            pool.add(remember(new Candidate(UUID.randomUUID(), "quiz", null)));
        }

        assertThat(LiveSeriesDraw.pick(pool, 4, new Random(2))).hasSize(4).doesNotHaveDuplicates();
    }

    @Test
    void shouldGiveFewerCardsThanAskedWhenThePoolIsSmaller() {
        List<Candidate> pool = subject("java", 3, 1);

        assertThat(LiveSeriesDraw.pick(pool, 10, new Random(0))).hasSize(3);
        assertThat(LiveSeriesDraw.pick(List.of(), 10, new Random(0))).isEmpty();
    }

    @Test
    void shouldNotDependOnTheOrderOfTheCatalogue() {
        List<Candidate> pool = new ArrayList<>(subject("java", 8, 2));
        pool.addAll(subject("go", 8, 2));
        List<Candidate> reversed = new ArrayList<>(pool).reversed();

        assertThat(LiveSeriesDraw.pick(reversed, 10, new Random(9)))
                .isEqualTo(LiveSeriesDraw.pick(pool, 10, new Random(9)));
    }

    @Test
    void shouldRefuseToDrawNoQuestion() {
        assertThatThrownBy(() -> LiveSeriesDraw.pick(List.of(), 0, new Random(0)))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private Map<String, Long> countBySubject(List<UUID> series) {
        return series.stream()
                .collect(Collectors.groupingBy(card -> candidate(card).subjectSlug(), Collectors.counting()));
    }

    private List<Candidate> subject(String slug, int notions, int cardsPerNotion) {
        List<Candidate> cards = new ArrayList<>();
        for (int notion = 0; notion < notions; notion++) {
            UUID notionId = UUID.randomUUID();
            for (int card = 0; card < cardsPerNotion; card++) {
                cards.add(remember(new Candidate(UUID.randomUUID(), slug, notionId)));
            }
        }
        return cards;
    }

    private Candidate candidate(UUID cardId) {
        return Objects.requireNonNull(byCard.get(cardId), "carte hors du tirage");
    }

    private Candidate remember(Candidate candidate) {
        byCard.put(candidate.cardId(), candidate);
        return candidate;
    }
}
