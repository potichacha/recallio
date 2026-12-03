package com.recallio.live.infrastructure;

import com.recallio.live.domain.LiveGame.Standing;
import com.recallio.live.domain.LiveGameResult;
import com.recallio.live.domain.LiveResultRepository;
import com.recallio.live.domain.PlayerColor;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import jakarta.transaction.Transactional;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Requêtes natives : un résultat s'écrit une fois, en bloc, et se relit tel quel. La couleur d'un joueur et ses temps de
 * réponse ne sont pas gardés : ils ne servent qu'à l'écran de fin, lu depuis la partie en mémoire. La ligne d'un
 * invité (ADR 0082) est marquée ; son nom et son identifiant, déjà anonymes dans le résultat, ne désignent personne.
 */
@ApplicationScoped
public class JpaLiveResultRepository implements LiveResultRepository {

    private final EntityManager entityManager;

    public JpaLiveResultRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    @Transactional
    public void save(LiveGameResult result) {
        // Une partie à code n'a pas de groupe : la colonne est omise plutôt que liée à une valeur nulle sans type.
        UUID groupId = result.groupId();
        Query insert = entityManager
                .createNativeQuery(
                        """
                        insert into live_game
                            (id, %s subject_slug, subject_slugs, host_id, started_at, finished_at, question_count)
                        values
                            (:id, %s :subject, cast(:subjects as text[]), :hostId, :startedAt, :finishedAt, :questionCount)
                        on conflict do nothing
                        """.formatted(groupId == null ? "" : "group_id,", groupId == null ? "" : ":groupId,"))
                .setParameter("id", result.gameId())
                .setParameter("subject", result.subjectSlug())
                .setParameter("subjects", result.subjectSlugs().toArray(String[]::new))
                .setParameter("hostId", result.hostId())
                .setParameter("startedAt", result.startedAt())
                .setParameter("finishedAt", result.finishedAt())
                .setParameter("questionCount", result.questionCount());
        if (groupId != null) {
            insert.setParameter("groupId", groupId);
        }
        int inserted = insert.executeUpdate();
        if (inserted == 0) {
            return;
        }
        for (Standing standing : result.standings()) {
            entityManager
                    .createNativeQuery("""
                            insert into live_game_player
                                (game_id, user_id, display_name, rank, score, correct_count, guest)
                            values (:gameId, :userId, :displayName, :rank, :score, :correctCount, :guest)
                            """)
                    .setParameter("gameId", result.gameId())
                    .setParameter("userId", standing.userId())
                    .setParameter("displayName", standing.displayName())
                    .setParameter("rank", standing.rank())
                    .setParameter("score", standing.score())
                    .setParameter("correctCount", standing.correctCount())
                    .setParameter("guest", standing.guest())
                    .executeUpdate();
        }
    }

    @Override
    @Transactional(Transactional.TxType.SUPPORTS)
    public List<LiveGameResult> recentOfGroup(UUID groupId, int limit) {
        List<?> games = entityManager
                .createNativeQuery("""
                        select id, subject_slug, host_id, started_at, finished_at, question_count, subject_slugs
                        from live_game
                        where group_id = :groupId
                        order by finished_at desc, id
                        limit :limit
                        """)
                .setParameter("groupId", groupId)
                .setParameter("limit", limit)
                .getResultList();
        if (games.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<Standing>> standings = standingsOf(
                games.stream().map(row -> (UUID) ((Object[]) row)[0]).toList());
        return games.stream()
                .map(Object[].class::cast)
                .map(row -> new LiveGameResult(
                        (UUID) row[0],
                        groupId,
                        (String) row[1],
                        (UUID) row[2],
                        instant(row[3]),
                        instant(row[4]),
                        ((Number) row[5]).intValue(),
                        standings.getOrDefault((UUID) row[0], List.of()),
                        subjects(row[6], (String) row[1])))
                .toList();
    }

    private Map<UUID, List<Standing>> standingsOf(List<UUID> gameIds) {
        List<?> rows = entityManager
                .createNativeQuery("""
                        select game_id, user_id, display_name, rank, score, correct_count, guest
                        from live_game_player
                        where game_id = any(cast(:gameIds as uuid[]))
                        order by game_id, rank, display_name
                        """)
                .setParameter("gameIds", gameIds.toArray(UUID[]::new))
                .getResultList();
        Map<UUID, List<Standing>> byGame = new HashMap<>();
        for (Object row : rows) {
            Object[] columns = (Object[]) row;
            byGame.computeIfAbsent((UUID) columns[0], _ -> new ArrayList<>())
                    .add(new Standing(
                            ((Number) columns[3]).intValue(),
                            (UUID) columns[1],
                            (String) columns[2],
                            ((Number) columns[4]).intValue(),
                            ((Number) columns[5]).intValue(),
                            0,
                            PlayerColor.DEFAULT,
                            null,
                            0,
                            null,
                            null,
                            (Boolean) columns[6]));
        }
        return byGame;
    }

    /** Les sujets de la partie ; une ligne écrite avant la colonne n'a que son sujet (ADR 0080). */
    private static List<String> subjects(Object column, String subjectSlug) {
        List<String> slugs = column instanceof String[] array ? List.of(array) : List.of();
        return slugs.isEmpty() ? List.of(subjectSlug) : slugs;
    }

    /** Selon le pilote, une colonne {@code timestamptz} arrive en {@link Instant}, {@link OffsetDateTime} ou {@link Timestamp}. */
    private static Instant instant(Object value) {
        return switch (value) {
            case OffsetDateTime dateTime -> dateTime.toInstant();
            case Timestamp timestamp -> timestamp.toInstant();
            default -> (Instant) value;
        };
    }
}
