package com.recallio.live.infrastructure;

import com.recallio.platform.domain.PersonalData;
import com.recallio.platform.infrastructure.PersonalDataSql;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Les parties live terminées de l'utilisateur (ADR 0023). Le résultat d'une partie est celui de tous ses joueurs : il
 * reste, mais le nom enregistré avec lui est remplacé.
 *
 * <p>Un invité (ADR 0082) n'a rien à exporter ni à effacer : sa ligne ne porte ni son pseudo, ni rien qui le relie à un
 * compte ou à une personne. Son identifiant, tiré pour la partie, n'est celui d'aucun utilisateur : ces requêtes ne le
 * rencontrent jamais.
 */
@ApplicationScoped
public class LivePersonalData implements PersonalData {

    private final PersonalDataSql sql;

    public LivePersonalData(PersonalDataSql sql) {
        this.sql = sql;
    }

    @Override
    public String section() {
        return "live";
    }

    @Override
    public Map<String, List<Map<String, @Nullable Object>>> export(UUID userId) {
        Map<String, List<Map<String, @Nullable Object>>> tables = new LinkedHashMap<>();
        tables.put("live_game_player", sql.rowsOf("live_game_player", "game_id", userId));
        return tables;
    }

    @Override
    public void erase(UUID userId) {
        sql.execute(
                "update live_game_player set display_name = '" + DELETED_ACCOUNT_NAME + "' where user_id = :userId",
                userId);
    }
}
