package com.recallio.live.domain;

import java.time.Duration;
import java.time.Instant;

/**
 * Les codes de partie ratés d'un compte, contre l'essai en force (ADR 0080, sur l'idée de l'ADR 0079) : une fenêtre qui
 * s'ouvre au premier essai raté, et le nombre d'essais ratés depuis.
 */
public record JoinAttempts(Instant windowStartedAt, int failures) {

    /** De quoi se tromper en recopiant six chiffres, pas de quoi balayer un million de codes. */
    public static final int MAX_FAILURES = 10;

    /** Courte : on tape un code avec l'hôte à côté, une heure d'attente gâcherait la partie. */
    public static final Duration WINDOW = Duration.ofMinutes(10);

    /** Vrai si le compte a épuisé ses essais et que sa fenêtre n'est pas finie. */
    public boolean isBlockedAt(Instant now) {
        return failures >= MAX_FAILURES && !isOverAt(now);
    }

    /** Vrai si la fenêtre est finie : le prochain essai raté en ouvre une autre. */
    public boolean isOverAt(Instant now) {
        return !now.isBefore(windowStartedAt.plus(WINDOW));
    }

    /** Les essais après un essai raté de plus : dans la même fenêtre, ou dans une nouvelle si elle est finie. */
    public JoinAttempts afterFailureAt(Instant now) {
        return isOverAt(now) ? first(now) : new JoinAttempts(windowStartedAt, failures + 1);
    }

    /** Le premier essai raté d'un compte : il ouvre sa fenêtre. */
    public static JoinAttempts first(Instant now) {
        return new JoinAttempts(now, 1);
    }
}
