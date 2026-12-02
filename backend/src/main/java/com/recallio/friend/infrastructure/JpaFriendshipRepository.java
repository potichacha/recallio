package com.recallio.friend.infrastructure;

import com.recallio.friend.domain.Friendship;
import com.recallio.friend.domain.FriendshipRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/** Un module simple, aux requêtes natives, sans entité (CLAUDE.md, section 4.3). */
@ApplicationScoped
public class JpaFriendshipRepository implements FriendshipRepository {

    private static final String USER_ID = "userId";
    private static final String FRIEND_ID = "friendId";
    private static final String FRIENDSHIP_ID = "friendshipId";

    private static final String SELECT = """
            select f.id, m.user_id, m.friend_id, f.created_at
            from friendship_member m join friendship f on f.id = m.friendship_id
            where m.user_id = :userId
            """;

    private final EntityManager entityManager;

    public JpaFriendshipRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public List<Friendship> of(UUID userId) {
        return read(entityManager
                .createNativeQuery(SELECT + " order by f.created_at, f.id")
                .setParameter(USER_ID, userId));
    }

    @Override
    public Optional<Friendship> find(UUID userId, UUID friendshipId) {
        return read(entityManager
                        .createNativeQuery(SELECT + " and f.id = :friendshipId")
                        .setParameter(USER_ID, userId)
                        .setParameter(FRIENDSHIP_ID, friendshipId))
                .stream()
                .findFirst();
    }

    @Override
    public Optional<Friendship> between(UUID userId, UUID friendId) {
        return read(entityManager
                        .createNativeQuery(SELECT + " and m.friend_id = :friendId")
                        .setParameter(USER_ID, userId)
                        .setParameter(FRIEND_ID, friendId))
                .stream()
                .findFirst();
    }

    @Override
    public int count(UUID userId) {
        return SqlValues.integer(entityManager
                .createNativeQuery("select count(*) from friendship_member where user_id = :userId")
                .setParameter(USER_ID, userId)
                .getSingleResult());
    }

    /**
     * {@code ON CONFLICT DO NOTHING} : si les deux comptes s'acceptent l'un l'autre au même instant, le second attend
     * le premier, n'insère rien, et retire l'amitié qu'il venait de créer.
     */
    @Override
    public boolean create(UUID id, UUID userId, UUID friendId, Instant now) {
        entityManager
                .createNativeQuery("insert into friendship (id, created_at) values (:friendshipId, :now)")
                .setParameter(FRIENDSHIP_ID, id)
                .setParameter("now", now)
                .executeUpdate();
        int inserted = entityManager
                .createNativeQuery("""
                        insert into friendship_member (friendship_id, user_id, friend_id)
                        values (:friendshipId, :userId, :friendId), (:friendshipId, :friendId, :userId)
                        on conflict (user_id, friend_id) do nothing
                        """)
                .setParameter(FRIENDSHIP_ID, id)
                .setParameter(USER_ID, userId)
                .setParameter(FRIEND_ID, friendId)
                .executeUpdate();
        if (inserted < 2) {
            delete(id);
            return false;
        }
        return true;
    }

    @Override
    public void delete(UUID friendshipId) {
        // Ses deux côtés et ses quêtes à deux partent avec elle (ON DELETE CASCADE).
        entityManager
                .createNativeQuery("delete from friendship where id = :friendshipId")
                .setParameter(FRIENDSHIP_ID, friendshipId)
                .executeUpdate();
    }

    private static List<Friendship> read(Query query) {
        List<?> rows = query.getResultList();
        return rows.stream()
                .map(row -> (Object[]) row)
                .map(row -> new Friendship((UUID) row[0], (UUID) row[1], (UUID) row[2], SqlValues.instant(row[3])))
                .toList();
    }
}
