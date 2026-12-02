package com.recallio.friend.infrastructure;

import com.recallio.platform.domain.PersonalData;
import com.recallio.platform.infrastructure.PersonalDataSql;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Les amitiés de l'utilisateur, son lien d'invitation, ses essais ratés et ses quêtes à deux (ADR 0081). Tout part avec
 * le compte, et l'amitié disparaît aussi chez l'autre : il n'y reste ni nom, ni identifiant. L'XP qu'une quête à deux a
 * rapportée à son ami reste dans le registre de celui-ci.
 *
 * <p>L'export ne nomme pas les amis : il rend l'identifiant de chaque amitié, celui que l'API montre, jamais celui de
 * l'autre compte. L'empreinte du jeton d'invitation ne sort pas du serveur.
 */
@ApplicationScoped
public class FriendPersonalData implements PersonalData {

    private final PersonalDataSql sql;

    public FriendPersonalData(PersonalDataSql sql) {
        this.sql = sql;
    }

    @Override
    public String section() {
        return "friend";
    }

    @Override
    public Map<String, List<Map<String, @Nullable Object>>> export(UUID userId) {
        Map<String, List<Map<String, @Nullable Object>>> tables = new LinkedHashMap<>();
        tables.put("friendship_member", sql.rows("""
                select m.friendship_id, m.user_id, f.created_at
                from friendship_member m join friendship f on f.id = m.friendship_id
                where m.user_id = :userId
                order by f.created_at, f.id
                """, userId));
        tables.put("friend_invitation", sql.rows("""
                select user_id, created_at, expires_at from friend_invitation where user_id = :userId
                """, userId));
        tables.put("friend_invitation_attempt", sql.rowsOf("friend_invitation_attempt", "user_id", userId));
        tables.put("duo_quest", sql.rows("""
                select q.id, q.friendship_id, q.kind, q.week_start, q.proposer_id = :userId as proposed_by_me,
                       q.proposed_at, q.accepted_at, q.completed_at
                from duo_quest q
                where q.proposer_id = :userId or q.partner_id = :userId
                order by q.proposed_at, q.id
                """, userId));
        tables.put("duo_quest_member", sql.rowsOf("duo_quest_member", "week_start", userId));
        return tables;
    }

    @Override
    public void erase(UUID userId) {
        // L'amitié part des deux côtés, avec ses quêtes à deux et leurs engagements (ON DELETE CASCADE).
        sql.execute("""
                delete from friendship
                where id in (select friendship_id from friendship_member where user_id = :userId)
                """, userId);
        sql.deleteFrom("friend_invitation", userId);
        sql.deleteFrom("friend_invitation_attempt", userId);
    }
}
