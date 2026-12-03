package com.recallio.live.domain;

import java.util.LinkedHashSet;
import java.util.List;

/**
 * Les réglages d'une partie à code (planche « Partie », ADR 0080), que l'hôte change tant que la partie n'a pas démarré.
 * Elle s'ouvre par défaut à qui n'a pas de compte (ADR 0082) : l'hôte peut la réserver aux comptes.
 *
 * @param subjectSlugs les sujets de la partie, sans doublon, dans l'ordre choisi
 * @param questionCount le nombre de questions voulu ; la partie en pose moins si les sujets n'en ont pas autant
 * @param questionSeconds le chrono d'une question
 * @param hostPlays vrai si l'hôte répond aux questions ; faux s'il présente la partie sur un écran, sans jouer
 * @param guestsAllowed vrai si la partie se rejoint aussi sans compte, avec un pseudo (ADR 0082)
 */
public record CodeGameSettings(
        List<String> subjectSlugs, int questionCount, int questionSeconds, boolean hostPlays, boolean guestsAllowed) {

    public static final int MAX_SUBJECTS = 5;

    public static final int MIN_QUESTIONS = 5;
    public static final int MAX_QUESTIONS = 20;
    public static final int DEFAULT_QUESTIONS = 10;

    public static final int MIN_QUESTION_SECONDS = 10;
    public static final int MAX_QUESTION_SECONDS = 60;
    public static final int DEFAULT_QUESTION_SECONDS = 20;

    public static final boolean DEFAULT_HOST_PLAYS = true;

    /** La planche « Rejoindre » l'annonce : « Pas besoin de compte ». */
    public static final boolean DEFAULT_GUESTS_ALLOWED = true;

    public CodeGameSettings {
        subjectSlugs = List.copyOf(new LinkedHashSet<>(subjectSlugs));
        if (subjectSlugs.isEmpty() || subjectSlugs.size() > MAX_SUBJECTS) {
            throw new IllegalArgumentException("Une partie porte sur 1 à %d sujets".formatted(MAX_SUBJECTS));
        }
        if (questionCount < MIN_QUESTIONS || questionCount > MAX_QUESTIONS) {
            throw new IllegalArgumentException("Nombre de questions hors bornes : " + questionCount);
        }
        if (questionSeconds < MIN_QUESTION_SECONDS || questionSeconds > MAX_QUESTION_SECONDS) {
            throw new IllegalArgumentException("Temps par question hors bornes : " + questionSeconds);
        }
    }

    /** Des réglages qui ne disent rien des invités : la partie leur est ouverte, comme par défaut. */
    public CodeGameSettings(List<String> subjectSlugs, int questionCount, int questionSeconds, boolean hostPlays) {
        this(subjectSlugs, questionCount, questionSeconds, hostPlays, DEFAULT_GUESTS_ALLOWED);
    }

    /** Les mêmes réglages, pour un hôte qui joue : celui qui hérite du rôle était déjà un joueur. */
    public CodeGameSettings withHostPlaying() {
        return new CodeGameSettings(subjectSlugs, questionCount, questionSeconds, true, guestsAllowed);
    }
}
