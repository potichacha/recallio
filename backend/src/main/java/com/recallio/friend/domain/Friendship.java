package com.recallio.friend.domain;

import java.time.Instant;
import java.util.UUID;

/**
 * Une amitié, vue par l'un des deux amis (ADR 0081). Elle est réciproque : l'autre la voit sous le même identifiant, et
 * la retirer la retire pour les deux.
 *
 * @param id l'identifiant de l'amitié, le même pour les deux : c'est lui que l'API montre, pas celui de l'ami
 * @param since l'acceptation de l'invitation
 */
public record Friendship(UUID id, UUID userId, UUID friendId, Instant since) {

    /** Au-delà, il faut retirer un ami pour en ajouter un : une ligue se lit d'un coup d'œil, et se calcule vite. */
    public static final int MAX_FRIENDS = 50;
}
