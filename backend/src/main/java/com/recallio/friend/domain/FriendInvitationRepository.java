package com.recallio.friend.domain;

import java.util.Optional;
import java.util.UUID;

/** Les liens d'invitation (ADR 0081) : un par compte, retrouvé par l'empreinte de son jeton. */
public interface FriendInvitationRepository {

    /** Le lien du compte, même expiré. */
    Optional<FriendInvitation> ofInviter(UUID inviterId);

    /** Enregistre le lien du compte, à la place du précédent s'il en avait un. */
    void replace(FriendInvitation invitation, String tokenFingerprint);

    /** Efface le lien du compte ; sans effet s'il n'en a pas. */
    void revoke(UUID inviterId);

    Optional<FriendInvitation> find(String tokenFingerprint);

    /** Comme {@link #find}, en verrouillant le lien : deux acceptations du même lien passent l'une après l'autre. */
    Optional<FriendInvitation> lock(String tokenFingerprint);
}
