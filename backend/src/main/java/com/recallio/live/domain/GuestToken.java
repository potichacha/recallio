package com.recallio.live.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Le jeton d'un invité (ADR 0082) : la preuve qu'il a sa place dans une partie à code, et dans celle-là seulement. Un
 * secret opaque, tiré au hasard, qui ne porte aucune information : la partie n'en garde que l'empreinte
 * ({@link #digest()}), et la compare en temps constant.
 *
 * @param value le secret, en base64 pour les adresses (lettres, chiffres, {@code -} et {@code _}) : il tient dans un
 *     en-tête comme dans un sous-protocole de WebSocket
 */
public record GuestToken(String value) {

    /** 256 bits d'aléa : un jeton ne se devine pas. */
    public static final int SECRET_BYTES = 32;

    /** Ce que donnent {@link #SECRET_BYTES} octets en base64 sans remplissage. */
    public static final int LENGTH = 43;

    /**
     * Un jeton meurt avec sa partie, et au plus tard après ce temps. Une partie vit au plus une demi-heure en salle
     * d'attente, vingt questions d'une minute et leurs corrections, puis dix minutes de classement : à peine plus d'une
     * heure.
     */
    public static final Duration LIFETIME = Duration.ofMinutes(90);

    private static final String DIGEST_ALGORITHM = "SHA-256";

    public GuestToken {
        if (value.length() != LENGTH) {
            throw new IllegalArgumentException("Un jeton d'invité fait " + LENGTH + " caractères");
        }
    }

    /** Le jeton de ce secret, tiré par l'appelant. */
    public static GuestToken of(byte[] secret) {
        if (secret.length != SECRET_BYTES) {
            throw new IllegalArgumentException("Le secret d'un jeton d'invité fait " + SECRET_BYTES + " octets");
        }
        return new GuestToken(Base64.getUrlEncoder().withoutPadding().encodeToString(secret));
    }

    /** L'empreinte du jeton : ce que la partie garde, à la place du jeton. */
    public String digest() {
        return digestOf(value);
    }

    /** L'empreinte d'un jeton présenté, quel qu'il soit : c'est elle que l'on compare, jamais le jeton. */
    static String digestOf(String presented) {
        try {
            MessageDigest sha256 = MessageDigest.getInstance(DIGEST_ALGORITHM);
            return HexFormat.of().formatHex(sha256.digest(presented.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(DIGEST_ALGORITHM + " fait partie de toute JVM", e);
        }
    }

    /** Vrai si les deux empreintes sont égales ; le temps de la comparaison ne dit pas où elles diffèrent. */
    static boolean sameDigest(String first, String second) {
        return MessageDigest.isEqual(
                first.getBytes(StandardCharsets.US_ASCII), second.getBytes(StandardCharsets.US_ASCII));
    }

    /** Un jeton ne s'écrit ni dans un log ni dans un message d'erreur. */
    @Override
    public String toString() {
        return "GuestToken[***]";
    }
}
