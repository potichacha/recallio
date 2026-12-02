package com.recallio.friend.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * Les liens d'invitation ratés d'un compte, contre l'essai à la chaîne (ADR 0081, sur le patron de l'ADR 0079) : une
 * fenêtre d'une heure, qui s'ouvre au premier essai raté, et le nombre d'essais ratés depuis.
 */
public record InvitationAttempts(Instant windowStartedAt, int failures) {

    /** Un lien s'ouvre, il ne se recopie pas : dix ratés dans l'heure ne sont pas une maladresse. */
    public static final int MAX_FAILURES = 10;

    public static final Duration WINDOW = Duration.ofHours(1);

    /** Vrai si le compte a épuisé ses essais et que sa fenêtre n'est pas finie. */
    public boolean isBlockedAt(Instant now) {
        return failures >= MAX_FAILURES && !isOverAt(now);
    }

    /** Vrai si la fenêtre est finie : le prochain essai raté en ouvre une autre. */
    public boolean isOverAt(Instant now) {
        return !now.isBefore(windowStartedAt.plus(WINDOW));
    }

    /** Les essais après un essai raté de plus : dans la même fenêtre, ou dans une nouvelle si elle est finie. */
    public InvitationAttempts afterFailureAt(Instant now) {
        return isOverAt(now) ? first(now) : new InvitationAttempts(windowStartedAt, failures + 1);
    }

    /** Le premier essai raté d'un compte : il ouvre sa fenêtre. */
    public static InvitationAttempts first(Instant now) {
        return new InvitationAttempts(now, 1);
    }
}
