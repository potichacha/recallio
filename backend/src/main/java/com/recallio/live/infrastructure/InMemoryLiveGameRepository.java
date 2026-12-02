package com.recallio.live.infrastructure;

import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGameRepository;
import jakarta.enterprise.context.ApplicationScoped;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Les parties ouvertes, dans la mémoire de l'instance : elles ne survivent pas à un redémarrage (ADR 0021). */
@ApplicationScoped
public class InMemoryLiveGameRepository implements LiveGameRepository {

    private final Map<UUID, LiveGame> games = new ConcurrentHashMap<>();
    /** La partie ouverte de chaque groupe ; {@code computeIfAbsent} rend l'enregistrement atomique. */
    private final Map<UUID, UUID> openGameByGroup = new ConcurrentHashMap<>();
    /** La salle d'attente de chaque code en cours (ADR 0080) ; atomique de la même façon. */
    private final Map<GameCode, UUID> lobbyByCode = new ConcurrentHashMap<>();

    @Override
    public Optional<LiveGame> registerUnlessGroupHasOne(LiveGame game) {
        UUID groupId = game.groupId();
        if (groupId == null) {
            throw new IllegalArgumentException("La partie " + game.id() + " n'est pas celle d'un groupe");
        }
        UUID openId = openGameByGroup.computeIfAbsent(groupId, _ -> {
            games.put(game.id(), game);
            return game.id();
        });
        return openId.equals(game.id()) ? Optional.empty() : Optional.ofNullable(games.get(openId));
    }

    @Override
    public boolean registerUnlessCodeTaken(LiveGame game) {
        GameCode code = game.code();
        if (code == null) {
            throw new IllegalArgumentException("La partie " + game.id() + " n'a pas de code");
        }
        UUID ownerId = lobbyByCode.computeIfAbsent(code, _ -> {
            games.put(game.id(), game);
            return game.id();
        });
        return ownerId.equals(game.id());
    }

    @Override
    public Optional<LiveGame> findOpenByCode(GameCode code) {
        return Optional.ofNullable(lobbyByCode.get(code)).map(games::get).filter(game -> code.equals(game.openCode()));
    }

    @Override
    public void releaseCode(LiveGame game) {
        GameCode code = game.code();
        if (code != null) {
            lobbyByCode.remove(code, game.id());
        }
    }

    @Override
    public int unfinishedCountHostedBy(UUID userId) {
        return (int) games.values().stream()
                .filter(game -> game.isCodeGame() && game.isUnfinishedAndHostedBy(userId))
                .count();
    }

    @Override
    public Optional<LiveGame> findById(UUID gameId) {
        return Optional.ofNullable(games.get(gameId));
    }

    @Override
    public Optional<LiveGame> findOpenByGroup(UUID groupId) {
        return Optional.ofNullable(openGameByGroup.get(groupId)).map(games::get);
    }

    @Override
    public int openCount() {
        return games.size();
    }

    @Override
    public void remove(LiveGame game) {
        games.remove(game.id());
        UUID groupId = game.groupId();
        if (groupId != null) {
            openGameByGroup.remove(groupId, game.id());
        }
        releaseCode(game);
    }
}
