package com.recallio.live.infrastructure;

import com.recallio.live.application.LiveMetrics;
import com.recallio.live.domain.LiveGameRepository;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.quarkus.runtime.Startup;
import jakarta.enterprise.context.ApplicationScoped;

/**
 * Les métriques du mode live (ADR 0024, 0080, 0082) : de quoi voir la charge (parties ouvertes) et l'usage (parties jouées,
 * réponses). Créé au démarrage, pour que la jauge existe avant la première partie.
 */
@Startup
@ApplicationScoped
public class MicrometerLiveMetrics implements LiveMetrics {

    private final Counter started;
    private final Counter finished;
    private final Counter answers;
    private final Counter codeGamesOpened;
    private final Counter codeAttemptsFailed;
    private final Counter lobbiesExpired;
    private final Counter guestsJoined;
    private final Counter lobbiesLeftToGuests;

    public MicrometerLiveMetrics(MeterRegistry registry, LiveGameRepository games) {
        Gauge.builder("recallio.live.games.open", games, LiveGameRepository::openCount)
                .description("Parties live en mémoire (salle d'attente, en cours ou tout juste finies)")
                .register(registry);
        started = Counter.builder("recallio.live.games.started")
                .description("Parties live démarrées")
                .register(registry);
        finished = Counter.builder("recallio.live.games.finished")
                .description("Parties live jouées jusqu'au bout")
                .register(registry);
        answers = Counter.builder("recallio.live.answers")
                .description("Réponses reçues aux questions live")
                .register(registry);
        codeGamesOpened = Counter.builder("recallio.live.code.games.opened")
                .description("Parties à code ouvertes")
                .register(registry);
        codeAttemptsFailed = Counter.builder("recallio.live.code.attempts.failed")
                .description("Codes de partie ratés : une hausse brusque est un essai en force")
                .register(registry);
        lobbiesExpired = Counter.builder("recallio.live.code.lobbies.expired")
                .description("Salles d'attente à code fermées sans avoir démarré, avec du monde dedans")
                .register(registry);
        guestsJoined = Counter.builder("recallio.live.code.guests.joined")
                .description("Places prises sans compte dans des parties à code")
                .register(registry);
        lobbiesLeftToGuests = Counter.builder("recallio.live.code.lobbies.left-to-guests")
                .description("Salles d'attente à code fermées parce que leur hôte n'y laissait que des invités")
                .register(registry);
    }

    @Override
    public void gameStarted() {
        started.increment();
    }

    @Override
    public void gameFinished() {
        finished.increment();
    }

    @Override
    public void answerReceived() {
        answers.increment();
    }

    @Override
    public void codeGameOpened() {
        codeGamesOpened.increment();
    }

    @Override
    public void codeAttemptFailed() {
        codeAttemptsFailed.increment();
    }

    @Override
    public void lobbyExpired() {
        lobbiesExpired.increment();
    }

    @Override
    public void guestJoined() {
        guestsJoined.increment();
    }

    @Override
    public void lobbyLeftToGuests() {
        lobbiesLeftToGuests.increment();
    }
}
