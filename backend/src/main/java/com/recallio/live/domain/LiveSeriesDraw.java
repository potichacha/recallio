package com.recallio.live.domain;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Deque;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.random.RandomGenerator;
import org.jspecify.annotations.Nullable;

/**
 * Le tirage des questions d'une partie sur plusieurs sujets (ADR 0080). Les sujets passent à tour de rôle : chacun donne
 * autant de questions que les autres, à une près, tant qu'il lui en reste. Dans un sujet, on prend une carte de chaque
 * notion avant d'en prendre une deuxième : deux questions d'une même notion ne sortent que si le sujet n'a plus de
 * notion neuve.
 */
public final class LiveSeriesDraw {

    private LiveSeriesDraw() {}

    /**
     * Une carte que la partie peut poser.
     *
     * @param notionId sa notion ; {@code null} pour une carte d'un document Markdown, qui compte alors pour elle seule
     */
    public record Candidate(
            UUID cardId, String subjectSlug, @Nullable UUID notionId) {

        private UUID notionKey() {
            return notionId == null ? cardId : notionId;
        }
    }

    /**
     * @param count le nombre de cartes voulu ; au moins 1
     * @return au plus {@code count} cartes, dans l'ordre où les poser ; moins si les candidats n'en comptent pas autant
     */
    public static List<UUID> pick(List<Candidate> candidates, int count, RandomGenerator random) {
        if (count < 1) {
            throw new IllegalArgumentException("Une partie a au moins une question");
        }
        List<Deque<Candidate>> subjects =
                new ArrayList<>(bySubject(candidates, random).values());
        Collections.shuffle(subjects, random);
        List<UUID> series = new ArrayList<>(count);
        while (series.size() < count && !subjects.isEmpty()) {
            Iterator<Deque<Candidate>> turn = subjects.iterator();
            while (turn.hasNext() && series.size() < count) {
                Deque<Candidate> cards = turn.next();
                series.add(cards.removeFirst().cardId());
                if (cards.isEmpty()) {
                    turn.remove();
                }
            }
        }
        return series;
    }

    /** Les cartes de chaque sujet, dans l'ordre où il les donnera. */
    private static Map<String, Deque<Candidate>> bySubject(List<Candidate> candidates, RandomGenerator random) {
        List<Candidate> shuffled = new ArrayList<>(candidates);
        // Le tri rend le mélange indépendant de l'ordre dans lequel le catalogue donne les cartes.
        shuffled.sort(Comparator.comparing(Candidate::cardId));
        Collections.shuffle(shuffled, random);
        Map<String, List<Candidate>> subjects = new LinkedHashMap<>();
        for (Candidate candidate : shuffled) {
            subjects.computeIfAbsent(candidate.subjectSlug(), _ -> new ArrayList<>())
                    .add(candidate);
        }
        Map<String, Deque<Candidate>> ordered = new LinkedHashMap<>();
        subjects.forEach((subject, cards) -> ordered.put(subject, oneNotionAtATime(cards)));
        return ordered;
    }

    /** Une carte de chaque notion, puis une deuxième, et ainsi de suite. */
    private static Deque<Candidate> oneNotionAtATime(List<Candidate> cards) {
        Map<UUID, Deque<Candidate>> byNotion = new LinkedHashMap<>();
        for (Candidate card : cards) {
            byNotion.computeIfAbsent(card.notionKey(), _ -> new ArrayDeque<>()).add(card);
        }
        Deque<Candidate> ordered = new ArrayDeque<>(cards.size());
        while (!byNotion.isEmpty()) {
            Iterator<Deque<Candidate>> notions = byNotion.values().iterator();
            while (notions.hasNext()) {
                Deque<Candidate> ofNotion = notions.next();
                ordered.add(ofNotion.removeFirst());
                if (ofNotion.isEmpty()) {
                    notions.remove();
                }
            }
        }
        return ordered;
    }
}
