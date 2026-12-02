package com.recallio.live.domain;

/** Tire les codes des parties (ADR 0080) : avec {@code SecureRandom} dans l'infrastructure, à la main dans les tests. */
public interface GameCodes {

    GameCode next();
}
