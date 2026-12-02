package com.recallio.live.domain;

import java.util.Optional;
import java.util.UUID;

/**
 * Les parties ouvertes. En mémoire pour une seule instance du backend (ADR 0021) ; un stockage partagé (Valkey)
 * prendrait sa place si l'application passait à plusieurs instances.
 */
public interface LiveGameRepository {

    /**
     * Enregistre la partie, sauf si son groupe en a déjà une ouverte : la vérification et l'enregistrement sont
     * atomiques, deux lancements simultanés ne créent pas deux parties.
     *
     * @return la partie déjà ouverte du groupe, s'il y en avait une (la nouvelle n'est alors pas enregistrée)
     */
    Optional<LiveGame> registerUnlessGroupHasOne(LiveGame game);

    /**
     * Enregistre une partie à code, sauf si une autre salle d'attente porte déjà ce code (ADR 0080) : atomique, comme
     * pour un groupe.
     *
     * @return vrai si la partie est enregistrée ; faux si son code est pris
     */
    boolean registerUnlessCodeTaken(LiveGame game);

    /** La partie en salle d'attente qui porte ce code, s'il y en a une. */
    Optional<LiveGame> findOpenByCode(GameCode code);

    /** Rend le code de la partie au tirage : elle a démarré, il ne vaut plus rien. */
    void releaseCode(LiveGame game);

    /** Les parties à code de cet hôte qui ne sont pas finies : la limite par compte. */
    int unfinishedCountHostedBy(UUID userId);

    Optional<LiveGame> findById(UUID gameId);

    Optional<LiveGame> findOpenByGroup(UUID groupId);

    /** Les parties en mémoire, toutes confondues. */
    int openCount();

    /** Ferme la partie : elle n'est plus trouvée, son groupe peut en ouvrir une autre, son code est rendu. */
    void remove(LiveGame game);
}
