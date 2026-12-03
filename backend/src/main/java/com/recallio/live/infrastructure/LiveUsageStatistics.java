package com.recallio.live.infrastructure;

import com.recallio.platform.domain.UsageFeature;
import com.recallio.platform.domain.UsageStatistics;
import com.recallio.platform.infrastructure.UsageStatisticsSql;
import jakarta.enterprise.context.ApplicationScoped;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * L'usage vu par le module live (ADR 0076) : les joueurs des parties finies sur la période, celles d'un groupe d'un côté,
 * les parties à code de l'autre (ADR 0080). Une partie abandonnée ne laisse aucune ligne (ADR 0023) : elle ne se compte
 * pas. Les invités (ADR 0082) se comptent à part, par place : leurs identifiants ne désignent aucun compte.
 */
@ApplicationScoped
public class LiveUsageStatistics implements UsageStatistics {

    private static final String PLAYERS_OF_FINISHED_GAMES = """
            select distinct player.user_id
            from live_game_player player
            join live_game game on game.id = player.game_id
            where game.finished_at >= :from and game.finished_at < :to
            """;

    private static final String ACCOUNTS = " and not player.guest";

    private final UsageStatisticsSql sql;

    public LiveUsageStatistics(UsageStatisticsSql sql) {
        this.sql = sql;
    }

    @Override
    public Map<UsageFeature, Set<UUID>> featureUsers(Instant from, Instant to) {
        return Map.of(
                UsageFeature.LIVE_GAME,
                sql.usersBetween(PLAYERS_OF_FINISHED_GAMES + ACCOUNTS + " and game.group_id is not null", from, to),
                UsageFeature.CODE_GAME,
                sql.usersBetween(PLAYERS_OF_FINISHED_GAMES + ACCOUNTS + " and game.group_id is null", from, to),
                UsageFeature.GUEST_PLAY,
                sql.usersBetween(PLAYERS_OF_FINISHED_GAMES + " and player.guest", from, to));
    }
}
