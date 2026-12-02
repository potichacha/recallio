package com.recallio.friend.domain;

import com.recallio.platform.domain.ConflictException;
import com.recallio.platform.domain.DomainException;
import com.recallio.platform.domain.ResourceNotFoundException;
import com.recallio.platform.domain.TooManyRequestsException;

/** Les refus du module friend, chacun avec son code d'erreur stable. */
public final class FriendExceptions {

    private FriendExceptions() {}

    /**
     * Le lien ne marche pas : inconnu, mal formé, expiré, révoqué ou remplacé. Une seule erreur pour tous ces cas : elle
     * ne dit pas si le lien a existé.
     */
    public static final class InvalidFriendInvitationException extends DomainException {

        public static final String CODE = "friend.invitation-invalid";

        public InvalidFriendInvitationException() {
            super(CODE, "Ce lien d'invitation ne marche pas, ou plus. Demande à ton ami de t'en envoyer un nouveau.");
        }
    }

    /** On ne devient pas son propre ami : seul celui qui a créé le lien reçoit cette erreur. */
    public static final class OwnFriendInvitationException extends ConflictException {

        public static final String CODE = "friend.own-invitation";

        public OwnFriendInvitationException() {
            super(CODE, "C'est ton propre lien d'invitation : envoie-le à la personne que tu veux inviter.");
        }
    }

    public static final class TooManyFriendsException extends ConflictException {

        public static final String CODE = "friend.too-many-friends";

        public TooManyFriendsException() {
            super(
                    CODE,
                    "Tu as déjà " + Friendship.MAX_FRIENDS
                            + " amis, le maximum. Retires-en un pour en ajouter un autre.");
        }
    }

    public static final class InviterHasTooManyFriendsException extends ConflictException {

        public static final String CODE = "friend.inviter-has-too-many-friends";

        public InviterHasTooManyFriendsException() {
            super(CODE, "La personne qui t'invite a déjà le nombre maximal d'amis.");
        }
    }

    public static final class TooManyInvitationAttemptsException extends TooManyRequestsException {

        public static final String CODE = "friend.too-many-invitation-attempts";

        public TooManyInvitationAttemptsException() {
            super(CODE, "Tu as ouvert trop de liens d'invitation qui ne marchent pas. Réessaie dans une heure.");
        }
    }

    /** Une amitié inconnue, ou qui n'est pas la sienne : la même réponse. */
    public static final class FriendNotFoundException extends ResourceNotFoundException {

        public static final String CODE = "friend.not-found";

        public FriendNotFoundException() {
            super(CODE, "Tu n'as pas cet ami.");
        }
    }

    /** Une quête à deux inconnue, ou qui n'est pas la sienne : la même réponse. */
    public static final class DuoQuestNotFoundException extends ResourceNotFoundException {

        public static final String CODE = "friend.duo-quest-not-found";

        public DuoQuestNotFoundException() {
            super(CODE, "Cette quête à deux n'existe pas, ou plus.");
        }
    }

    public static final class DuoQuestAlreadyRunningException extends ConflictException {

        public static final String CODE = "friend.duo-quest-already-running";

        public DuoQuestAlreadyRunningException() {
            super(CODE, "Tu as déjà une quête à deux cette semaine : une seule à la fois.");
        }
    }

    public static final class DuoQuestOverException extends ConflictException {

        public static final String CODE = "friend.duo-quest-over";

        public DuoQuestOverException() {
            super(CODE, "La semaine de cette quête est finie. Proposes-en une nouvelle.");
        }
    }

    public static final class DuoQuestCompletedException extends ConflictException {

        public static final String CODE = "friend.duo-quest-completed";

        public DuoQuestCompletedException() {
            super(CODE, "Cette quête est terminée : elle reste jusqu'à la fin de la semaine.");
        }
    }
}
