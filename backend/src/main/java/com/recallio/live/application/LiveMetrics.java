package com.recallio.live.application;

/** Ce que l'on mesure du mode live (ADR 0024, 0080, 0082) ; implémenté avec Micrometer dans l'infrastructure. */
public interface LiveMetrics {

    void gameStarted();

    void gameFinished();

    void answerReceived();

    /** Une partie à code ouverte (ADR 0080). */
    default void codeGameOpened() {}

    /** Un code de partie raté : une saisie malheureuse, ou un essai en force s'il y en a beaucoup. */
    default void codeAttemptFailed() {}

    /** Une salle d'attente à code fermée sans avoir démarré, avec du monde dedans. */
    default void lobbyExpired() {}

    /** Un invité, sans compte, a pris place dans une partie à code (ADR 0082). */
    default void guestJoined() {}

    /** Une salle d'attente fermée parce que son hôte n'y laissait que des invités (ADR 0082). */
    default void lobbyLeftToGuests() {}
}
