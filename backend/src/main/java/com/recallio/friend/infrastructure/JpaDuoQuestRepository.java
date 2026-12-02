package com.recallio.friend.infrastructure;

import com.recallio.friend.domain.DuoQuest;
import com.recallio.friend.domain.DuoQuestKind;
import com.recallio.friend.domain.DuoQuestRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class JpaDuoQuestRepository implements DuoQuestRepository {

    private static final String USER_ID = "userId";
    private static final String QUEST_ID = "questId";
    private static final String WEEK_START = "weekStart";
    private static final String SINCE = "since";

    private static final String SELECT = """
            select q.id, q.friendship_id, q.proposer_id, q.partner_id, q.kind, q.week_start, q.proposed_at,
                   q.accepted_at, q.completed_at
            from duo_quest q
            """;
    private static final String ENGAGED =
            SELECT + " join duo_quest_member m on m.quest_id = q.id where m.user_id = :userId";

    private final EntityManager entityManager;

    public JpaDuoQuestRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public void create(DuoQuest quest) {
        entityManager
                .createNativeQuery("""
                        insert into duo_quest (id, friendship_id, proposer_id, partner_id, kind, week_start,
                            proposed_at, accepted_at, completed_at)
                        values (:questId, :friendshipId, :proposerId, :partnerId, :kind, :weekStart, :proposedAt,
                            null, null)
                        """)
                .setParameter(QUEST_ID, quest.id())
                .setParameter("friendshipId", quest.friendshipId())
                .setParameter("proposerId", quest.proposerId())
                .setParameter("partnerId", quest.partnerId())
                .setParameter("kind", quest.kind().name())
                .setParameter(WEEK_START, quest.weekStart())
                .setParameter("proposedAt", quest.proposedAt())
                .executeUpdate();
    }

    @Override
    public boolean join(UUID questId, UUID userId, LocalDate weekStart) {
        return entityManager
                        .createNativeQuery("""
                                insert into duo_quest_member (quest_id, user_id, week_start)
                                values (:questId, :userId, :weekStart)
                                on conflict (user_id, week_start) do nothing
                                """)
                        .setParameter(QUEST_ID, questId)
                        .setParameter(USER_ID, userId)
                        .setParameter(WEEK_START, weekStart)
                        .executeUpdate()
                > 0;
    }

    @Override
    public Optional<DuoQuest> lock(UUID questId) {
        return read(entityManager
                        .createNativeQuery(SELECT + " where q.id = :questId for update")
                        .setParameter(QUEST_ID, questId))
                .stream()
                .findFirst();
    }

    @Override
    public List<DuoQuest> engaged(UUID userId, LocalDate since) {
        return read(entityManager
                .createNativeQuery(ENGAGED + " and m.week_start >= :since order by q.week_start, q.id")
                .setParameter(USER_ID, userId)
                .setParameter(SINCE, since));
    }

    @Override
    public Optional<DuoQuest> running(UUID userId, LocalDate weekStart) {
        return read(entityManager
                        .createNativeQuery(ENGAGED + """
                                 and m.week_start = :weekStart
                                 and q.accepted_at is not null and q.completed_at is null
                                """)
                        .setParameter(USER_ID, userId)
                        .setParameter(WEEK_START, weekStart))
                .stream()
                .findFirst();
    }

    @Override
    public List<DuoQuest> proposedTo(UUID userId, LocalDate since) {
        return read(entityManager
                .createNativeQuery(SELECT + """
                         where q.partner_id = :userId and q.accepted_at is null and q.week_start >= :since
                         order by q.proposed_at, q.id
                        """)
                .setParameter(USER_ID, userId)
                .setParameter(SINCE, since));
    }

    @Override
    public void accept(UUID questId, Instant acceptedAt) {
        entityManager
                .createNativeQuery(
                        "update duo_quest set accepted_at = :acceptedAt where id = :questId and accepted_at is null")
                .setParameter("acceptedAt", acceptedAt)
                .setParameter(QUEST_ID, questId)
                .executeUpdate();
    }

    @Override
    public boolean complete(UUID questId, Instant completedAt) {
        return entityManager
                        .createNativeQuery("""
                                update duo_quest set completed_at = :completedAt
                                where id = :questId and accepted_at is not null and completed_at is null
                                """)
                        .setParameter("completedAt", completedAt)
                        .setParameter(QUEST_ID, questId)
                        .executeUpdate()
                > 0;
    }

    @Override
    public void delete(UUID questId) {
        entityManager
                .createNativeQuery("delete from duo_quest where id = :questId")
                .setParameter(QUEST_ID, questId)
                .executeUpdate();
    }

    private static List<DuoQuest> read(Query query) {
        List<?> rows = query.getResultList();
        return rows.stream()
                .map(row -> (Object[]) row)
                .map(row -> new DuoQuest(
                        (UUID) row[0],
                        (UUID) row[1],
                        (UUID) row[2],
                        (UUID) row[3],
                        DuoQuestKind.valueOf((String) row[4]),
                        SqlValues.localDate(row[5]),
                        SqlValues.instant(row[6]),
                        SqlValues.nullableInstant(row[7]),
                        SqlValues.nullableInstant(row[8])))
                .toList();
    }
}
