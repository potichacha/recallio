package com.recallio.live.application;

import com.recallio.live.domain.LiveGame.Snapshot;
import java.util.UUID;

/** Prévient les joueurs connectés qu'une partie a changé (implémenté par le WebSocket, dans la couche api). */
public interface LiveGameEvents {

    /** Diffuse l'état de la partie à toutes ses connexions, sans bloquer. */
    void changed(Snapshot game);

    /**
     * La partie a fermé sans avoir démarré (une salle d'attente à code restée ouverte trop longtemps, ADR 0080 ; ou que
     * son hôte a quittée en n'y laissant que des invités, ADR 0082) : ses connexions sont fermées, pour que personne
     * n'attende un départ qui ne viendra pas.
     */
    default void closed(UUID gameId) {}
}
