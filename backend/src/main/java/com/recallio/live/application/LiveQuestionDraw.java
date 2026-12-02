package com.recallio.live.application;

import com.recallio.content.CardChoice;
import com.recallio.content.CardDirectory;
import com.recallio.content.CardDirectory.ActiveCard;
import com.recallio.content.CardDirectory.CardFilter;
import com.recallio.content.CardDirectory.CardFilter.Grading;
import com.recallio.content.CardDirectory.CardSnapshot;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.LiveExceptions.NotEnoughQuestionsException;
import com.recallio.live.domain.LiveQuestion;
import com.recallio.live.domain.LiveSeriesDraw;
import com.recallio.live.domain.LiveSeriesDraw.Candidate;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Tire les questions d'une partie : des questions à choix, quel que soit leur format, corrigées par le serveur, au hasard
 * (ADR 0022, 0027, 0063). Pour un groupe, dans son sujet et ses thèmes ; pour une partie à code, dans ses sujets, mêlés
 * à parts égales (ADR 0080).
 */
@ApplicationScoped
public class LiveQuestionDraw {

    private final CardDirectory cards;
    private final LiveConfig config;

    public LiveQuestionDraw(CardDirectory cards, LiveConfig config) {
        this.cards = cards;
        this.config = config;
    }

    /**
     * @param themeSlugs la sélection de thèmes du groupe (ADR 0017) ; vide : tous les thèmes du sujet
     * @throws NotEnoughQuestionsException si le sujet compte moins de questions à choix que le minimum d'une partie
     */
    public List<LiveQuestion> draw(String subjectSlug, Set<String> themeSlugs) {
        CardFilter filter = new CardFilter(Set.of(subjectSlug), null, themeSlugs, Set.of(), Grading.CHOICES);
        List<UUID> pool = new ArrayList<>(
                cards.activeCards(filter).stream().map(ActiveCard::cardId).toList());
        if (pool.size() < config.minQuestions()) {
            throw new NotEnoughQuestionsException(pool.size(), config.minQuestions());
        }
        Collections.shuffle(pool, ThreadLocalRandom.current());
        List<UUID> series = pool.subList(0, Math.min(config.questionsPerGame(), pool.size()));
        return questions(series);
    }

    /**
     * Les questions d'une partie à code : autant que ses réglages en demandent si ses sujets en ont assez, réparties
     * entre eux, une carte par notion tant que c'est possible ({@link LiveSeriesDraw}).
     *
     * @throws NotEnoughQuestionsException si les sujets, ensemble, comptent moins de questions à choix que le minimum
     */
    public List<LiveQuestion> draw(CodeGameSettings settings) {
        CardFilter filter =
                new CardFilter(Set.copyOf(settings.subjectSlugs()), null, Set.of(), Set.of(), Grading.CHOICES);
        List<Candidate> pool = cards.activeCards(filter).stream()
                .map(card -> new Candidate(card.cardId(), card.subjectSlug(), card.notionId()))
                .toList();
        if (pool.size() < config.minQuestions()) {
            throw NotEnoughQuestionsException.inSubjects(pool.size(), config.minQuestions());
        }
        return questions(LiveSeriesDraw.pick(pool, settings.questionCount(), ThreadLocalRandom.current()));
    }

    private List<LiveQuestion> questions(List<UUID> series) {
        return cards.currentVersions(series).stream()
                .map(LiveQuestionDraw::question)
                .toList();
    }

    private static LiveQuestion question(CardSnapshot card) {
        return new LiveQuestion(
                card.cardId(),
                card.prompt(),
                card.choices().stream().map(CardChoice::text).toList(),
                card.correctChoices(),
                card.answer(),
                card.subjectSlug(),
                card.themeTitle());
    }
}
