package com.recallio.live.domain;

import com.recallio.live.domain.LiveGame.Standing;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Le résultat d'une partie finie, conservé (ADR 0023) : pour son groupe, ou pour ses joueurs si c'est une partie à code
 * (ADR 0080).
 *
 * @param groupId le groupe de la partie ; {@code null} pour une partie à code
 * @param subjectSlug le sujet de la partie, ou le premier si elle en mêle plusieurs
 * @param subjectSlugs tous les sujets de la partie
 */
public record LiveGameResult(
        UUID gameId,
        @Nullable UUID groupId,
        String subjectSlug,
        UUID hostId,
        Instant startedAt,
        Instant finishedAt,
        int questionCount,
        List<Standing> standings,
        List<String> subjectSlugs) {

    public LiveGameResult {
        standings = List.copyOf(standings);
        subjectSlugs = List.copyOf(subjectSlugs);
    }
}
