package com.recallio.live.domain;

/**
 * La couleur de la pastille d'un joueur, choisie en rejoignant une partie à code (planche « Rejoindre », ADR 0080). Le
 * nom sort dans l'API : ne pas renommer une valeur existante.
 */
public enum PlayerColor {
    VIOLET,
    GREEN,
    BLUE,
    ORANGE,
    RED,
    NIGHT;

    /** La couleur d'un joueur qui n'en a pas choisi : celle des parties de groupe. */
    public static final PlayerColor DEFAULT = VIOLET;
}
