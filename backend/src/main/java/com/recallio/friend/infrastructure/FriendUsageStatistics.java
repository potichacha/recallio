package com.recallio.friend.infrastructure;

import com.recallio.platform.domain.UsageFeature;
import com.recallio.platform.domain.UsageStatistics;
import com.recallio.platform.infrastructure.UsageStatisticsSql;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Instant;
import java.util.EnumMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * L'usage vu par le module friend (ADR 0076, ADR 0081) : les comptes qui ont au moins un ami à ce jour, et ceux qui se
 * sont engagés dans une quête à deux acceptée sur la période.
 */
@ApplicationScoped
public class FriendUsageStatistics implements UsageStatistics {

    private final UsageStatisticsSql sql;

    public FriendUsageStatistics(UsageStatisticsSql sql) {
        this.sql = sql;
    }

    @Override
    public Map<UsageFeature, Set<UUID>> featureUsers(Instant from, Instant to) {
        Map<UsageFeature, Set<UUID>> users = new EnumMap<>(UsageFeature.class);
        // Une amitié retirée ne laisse pas de trace : on ne compte que celles d'aujourd'hui.
        users.put(UsageFeature.FRIENDS, sql.users("select distinct user_id from friendship_member"));
        users.put(UsageFeature.DUO_QUEST, sql.usersBetween("""
                select proposer_id from duo_quest where accepted_at >= :from and accepted_at < :to
                union
                select partner_id from duo_quest where accepted_at >= :from and accepted_at < :to
                """, from, to));
        return users;
    }
}
