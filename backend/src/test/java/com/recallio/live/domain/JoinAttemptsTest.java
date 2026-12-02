package com.recallio.live.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class JoinAttemptsTest {

    private static final Instant NOW = Instant.parse("2026-12-02T18:00:00Z");

    @Test
    void shouldBlockOnceTheFailuresOfTheWindowAreSpent() {
        JoinAttempts attempts = JoinAttempts.first(NOW);
        for (int failure = 1; failure < JoinAttempts.MAX_FAILURES; failure++) {
            assertThat(attempts.isBlockedAt(NOW))
                    .as("après %d essais ratés", failure)
                    .isFalse();
            attempts = attempts.afterFailureAt(NOW.plusSeconds(failure));
        }

        assertThat(attempts.failures()).isEqualTo(JoinAttempts.MAX_FAILURES);
        assertThat(attempts.isBlockedAt(NOW.plusSeconds(60))).isTrue();
    }

    @Test
    void shouldUnblockWhenTheWindowEnds() {
        JoinAttempts spent = new JoinAttempts(NOW, JoinAttempts.MAX_FAILURES);
        Instant end = NOW.plus(JoinAttempts.WINDOW);

        assertThat(spent.isBlockedAt(end.minusMillis(1))).isTrue();
        assertThat(spent.isBlockedAt(end)).isFalse();
    }

    @Test
    void shouldOpenANewWindowWithTheFirstFailureAfterTheEnd() {
        JoinAttempts spent = new JoinAttempts(NOW, JoinAttempts.MAX_FAILURES);
        Instant later = NOW.plus(JoinAttempts.WINDOW).plusSeconds(5);

        assertThat(spent.afterFailureAt(later)).isEqualTo(new JoinAttempts(later, 1));
    }
}
