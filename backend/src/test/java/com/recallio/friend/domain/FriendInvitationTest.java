package com.recallio.friend.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Le lien d'invitation, son jeton et les essais ratés (ADR 0081). */
class FriendInvitationTest {

    private static final Instant NOW = Instant.parse("2026-12-02T10:00:00Z");

    @Test
    void shouldGenerateUnguessableTokens() {
        Set<String> tokens = new HashSet<>();
        for (int i = 0; i < 100; i++) {
            tokens.add(FriendInvitationToken.generate().value());
        }

        assertThat(tokens).hasSize(100).allMatch(token -> token.matches("[A-Za-z0-9_-]{32}"));
    }

    @Test
    void shouldParseOnlyWhatLooksLikeAToken() {
        String value = FriendInvitationToken.generate().value();

        assertThat(FriendInvitationToken.parse(value)).contains(new FriendInvitationToken(value));
        assertThat(FriendInvitationToken.parse("  " + value + "\n")).contains(new FriendInvitationToken(value));
        assertThat(FriendInvitationToken.parse("")).isEmpty();
        assertThat(FriendInvitationToken.parse("trop-court")).isEmpty();
        assertThat(FriendInvitationToken.parse(value + "x")).isEmpty();
        assertThat(FriendInvitationToken.parse(value.substring(1) + "!")).isEmpty();
        assertThatThrownBy(() -> new FriendInvitationToken("trop-court")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldKeepOnlyAFingerprint() {
        FriendInvitationToken token = FriendInvitationToken.generate();

        assertThat(token.fingerprint())
                .matches("[0-9a-f]{64}")
                .isEqualTo(new FriendInvitationToken(token.value()).fingerprint())
                .isNotEqualTo(FriendInvitationToken.generate().fingerprint())
                .doesNotContain(token.value());
    }

    @Test
    void shouldNeverPrintTheToken() {
        FriendInvitationToken token = FriendInvitationToken.generate();

        assertThat(token.toString()).doesNotContain(token.value());
    }

    @Test
    void shouldExpireAfterAWeek() {
        FriendInvitation invitation = FriendInvitation.create(UUID.randomUUID(), NOW);

        assertThat(invitation.expiresAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));
        assertThat(invitation.isActiveAt(NOW)).isTrue();
        assertThat(invitation.isActiveAt(invitation.expiresAt().minusMillis(1))).isTrue();
        assertThat(invitation.isActiveAt(invitation.expiresAt())).isFalse();
    }

    @Test
    void shouldBlockAfterTenFailuresUntilTheWindowEnds() {
        InvitationAttempts attempts = InvitationAttempts.first(NOW);
        for (int failure = 2; failure <= InvitationAttempts.MAX_FAILURES; failure++) {
            assertThat(attempts.isBlockedAt(NOW)).isFalse();
            attempts = attempts.afterFailureAt(NOW.plusSeconds(failure));
        }

        assertThat(attempts.failures()).isEqualTo(InvitationAttempts.MAX_FAILURES);
        assertThat(attempts.windowStartedAt()).isEqualTo(NOW);
        assertThat(attempts.isBlockedAt(NOW.plus(Duration.ofMinutes(59)))).isTrue();
        assertThat(attempts.isBlockedAt(NOW.plus(InvitationAttempts.WINDOW))).isFalse();
    }

    @Test
    void shouldOpenANewWindowOnceTheFirstIsOver() {
        InvitationAttempts attempts = new InvitationAttempts(NOW, InvitationAttempts.MAX_FAILURES);
        Instant later = NOW.plus(InvitationAttempts.WINDOW).plusSeconds(1);

        assertThat(attempts.afterFailureAt(later)).isEqualTo(new InvitationAttempts(later, 1));
    }
}
