package com.recallio.friend.infrastructure;

import com.recallio.friend.domain.FriendInvitation;
import com.recallio.friend.domain.FriendInvitationRepository;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class JpaFriendInvitationRepository implements FriendInvitationRepository {

    private static final String USER_ID = "userId";
    private static final String TOKEN_HASH = "tokenHash";
    private static final String SELECT = "select user_id, created_at, expires_at from friend_invitation";
    private static final String BY_TOKEN = SELECT + " where token_hash = :tokenHash";

    private final EntityManager entityManager;

    public JpaFriendInvitationRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public Optional<FriendInvitation> ofInviter(UUID inviterId) {
        return read(entityManager
                .createNativeQuery(SELECT + " where user_id = :userId")
                .setParameter(USER_ID, inviterId));
    }

    @Override
    public void replace(FriendInvitation invitation, String tokenFingerprint) {
        entityManager
                .createNativeQuery("""
                        insert into friend_invitation (user_id, token_hash, created_at, expires_at)
                        values (:userId, :tokenHash, :createdAt, :expiresAt)
                        on conflict (user_id) do update
                            set token_hash = excluded.token_hash,
                                created_at = excluded.created_at,
                                expires_at = excluded.expires_at
                        """)
                .setParameter(USER_ID, invitation.inviterId())
                .setParameter(TOKEN_HASH, tokenFingerprint)
                .setParameter("createdAt", invitation.createdAt())
                .setParameter("expiresAt", invitation.expiresAt())
                .executeUpdate();
    }

    @Override
    public void revoke(UUID inviterId) {
        entityManager
                .createNativeQuery("delete from friend_invitation where user_id = :userId")
                .setParameter(USER_ID, inviterId)
                .executeUpdate();
    }

    @Override
    public Optional<FriendInvitation> find(String tokenFingerprint) {
        return read(entityManager.createNativeQuery(BY_TOKEN).setParameter(TOKEN_HASH, tokenFingerprint));
    }

    @Override
    public Optional<FriendInvitation> lock(String tokenFingerprint) {
        return read(
                entityManager.createNativeQuery(BY_TOKEN + " for update").setParameter(TOKEN_HASH, tokenFingerprint));
    }

    private static Optional<FriendInvitation> read(Query query) {
        List<?> rows = query.getResultList();
        return rows.stream()
                .map(row -> (Object[]) row)
                .map(row -> new FriendInvitation((UUID) row[0], SqlValues.instant(row[1]), SqlValues.instant(row[2])))
                .findFirst();
    }
}
