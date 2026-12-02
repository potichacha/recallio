package com.recallio.live.domain;

import java.util.Optional;
import java.util.random.RandomGenerator;

/**
 * Le code d'une partie à code (ADR 0080) : six chiffres, que l'on se dicte ou que l'on lit sur l'écran de l'hôte. Il ne
 * vaut que tant que la partie est en salle d'attente.
 *
 * @param value les six chiffres, zéros de tête compris
 */
public record GameCode(String value) {

    public static final int LENGTH = 6;

    /** Le nombre de codes possibles : un million. */
    static final int SPACE = 1_000_000;

    public GameCode {
        if (!isWellFormed(value)) {
            throw new IllegalArgumentException("Un code de partie a six chiffres");
        }
    }

    /**
     * Le code saisi, aux espaces et aux tirets près : la planche l'écrit « 483 921 ». Vide si la saisie n'a pas la forme
     * d'un code.
     */
    public static Optional<GameCode> parse(String raw) {
        String digits = raw.replaceAll("[\\s\\u00a0\\u202f\\-\\u2010-\\u2015]", "");
        return isWellFormed(digits) ? Optional.of(new GameCode(digits)) : Optional.empty();
    }

    /** Un code tiré uniformément parmi le million possible. */
    public static GameCode random(RandomGenerator random) {
        return new GameCode("%06d".formatted(random.nextInt(SPACE)));
    }

    /** Seuls les chiffres ASCII comptent : {@link Character#isDigit} en accepterait d'autres écritures. */
    private static boolean isWellFormed(String digits) {
        return digits.length() == LENGTH && digits.chars().allMatch(digit -> digit >= '0' && digit <= '9');
    }
}
