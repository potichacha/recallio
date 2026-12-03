package com.recallio.live.domain;

/** Tire les jetons des invités (ADR 0082) : avec {@code SecureRandom} dans l'infrastructure, à la main dans les tests. */
public interface GuestTokens {

    GuestToken next();
}
