package com.recallio.live.domain;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Une question de la partie, figée au démarrage : une question à choix du sujet (ADR 0019, 0063), telle qu'elle était à
 * cet instant.
 *
 * @param correctChoices les positions des bonnes réponses, à partir de 0 ; jamais envoyées avant la correction
 * @param subjectSlug le sujet de la question, à afficher au-dessus d'elle quand la partie en mêle plusieurs (ADR 0080)
 * @param topic le thème de la question dans ce sujet (« Collections »)
 */
public record LiveQuestion(
        UUID cardId,
        String prompt,
        List<String> choices,
        Set<Integer> correctChoices,
        String explanation,
        @Nullable String subjectSlug,
        @Nullable String topic) {

    /** Une question sans son sujet ni son thème. */
    public LiveQuestion(
            UUID cardId, String prompt, List<String> choices, Set<Integer> correctChoices, String explanation) {
        this(cardId, prompt, choices, correctChoices, explanation, null, null);
    }

    public LiveQuestion {
        choices = List.copyOf(choices);
        correctChoices = Set.copyOf(correctChoices);
    }

    public boolean multipleAnswers() {
        return correctChoices.size() > 1;
    }

    /** Juste si toutes les bonnes réponses sont cochées, et elles seules (ADR 0019). */
    public boolean isCorrect(Set<Integer> selected) {
        return selected.equals(correctChoices);
    }
}
