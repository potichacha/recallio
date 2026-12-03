package com.recallio.live.domain;

import com.recallio.live.domain.LiveExceptions.InvalidGuestNameException;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;

/**
 * Le pseudo d'un invité (ADR 0082). Un compte a un nom de profil, que la partie reprend s'il n'en donne pas ; un invité
 * n'a que celui qu'il tape. Il s'affiche à tous les joueurs : il est court, d'une seule ligne, fait de lettres et de
 * chiffres. Aucun filtre de grossièretés : l'hôte voit qui entre dans sa salle.
 */
public final class GuestName {

    /** Un pseudo tient sur une ligne du classement. */
    public static final int MAX_LENGTH = 30;

    /**
     * Des lettres et des chiffres de toute écriture, séparés par un espace, un point, un tiret, un tiret bas ou une
     * apostrophe ; il commence par une lettre ou un chiffre. Ni saut de ligne, ni balise, ni émoji.
     */
    private static final Pattern ALLOWED = Pattern.compile("[\\p{L}\\p{N}][\\p{L}\\p{M}\\p{N} ._'\\u2019-]*");

    private static final Pattern SPACES = Pattern.compile("[\\s\\u00a0\\u202f]+");

    private GuestName() {}

    /**
     * Le pseudo saisi, sans espaces autour ni espaces doublés.
     *
     * @throws InvalidGuestNameException s'il est absent, vide, trop long, ou porte un caractère qui n'est pas permis
     */
    public static String parse(@Nullable String raw) {
        if (raw == null) {
            throw new InvalidGuestNameException();
        }
        String name = SPACES.matcher(raw).replaceAll(" ").strip();
        if (name.isEmpty()
                || name.length() > MAX_LENGTH
                || !ALLOWED.matcher(name).matches()) {
            throw new InvalidGuestNameException();
        }
        return name;
    }
}
