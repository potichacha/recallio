package com.recallio.friend.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Le secret d'un lien d'invitation entre amis (ADR 0081) : 24 octets tirés par {@link SecureRandom} (192 bits), en
 * base64url sans remplissage, soit 32 caractères. Qui le connaît peut devenir l'ami de celui qui l'a créé.
 *
 * <p>Le jeton n'est gardé nulle part : la base ne connaît que son {@linkplain #fingerprint() empreinte} (ADR 0079).
 */
public record FriendInvitationToken(String value) {

    /** Ce qu'une saisie peut mesurer au plus : au-delà, ce n'est pas un jeton. */
    public static final int MAX_INPUT_LENGTH = 100;

    private static final int RANDOM_BYTES = 24;
    private static final Pattern FORMAT = Pattern.compile("[A-Za-z0-9_-]{32}");
    private static final SecureRandom RANDOM = new SecureRandom();

    public FriendInvitationToken {
        if (!FORMAT.matcher(value).matches()) {
            throw new IllegalArgumentException("Jeton d'invitation mal formé");
        }
    }

    public static FriendInvitationToken generate() {
        byte[] bytes = new byte[RANDOM_BYTES];
        RANDOM.nextBytes(bytes);
        return new FriendInvitationToken(Base64.getUrlEncoder().withoutPadding().encodeToString(bytes));
    }

    /** Le jeton reçu, espaces autour retirés ; vide s'il n'a pas la forme d'un jeton (il n'ouvre alors rien). */
    public static Optional<FriendInvitationToken> parse(String input) {
        String trimmed = input.strip();
        return FORMAT.matcher(trimmed).matches() ? Optional.of(new FriendInvitationToken(trimmed)) : Optional.empty();
    }

    /**
     * L'empreinte SHA-256 du jeton, en hexadécimal : ce que la base garde, et son index. Le jeton est tiré au hasard
     * sur 192 bits : il n'y a rien à deviner, une empreinte rapide et sans sel suffit (ADR 0079).
     */
    public String fingerprint() {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 est garanti par la plateforme Java", e);
        }
    }

    /** Le jeton n'apparaît jamais en clair dans un message d'erreur ou un log. */
    @Override
    public String toString() {
        return "FriendInvitationToken[***]";
    }
}
