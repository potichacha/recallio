package com.recallio.live.domain;

import com.recallio.platform.domain.ConflictException;
import com.recallio.platform.domain.DomainException;
import com.recallio.platform.domain.ForbiddenException;
import com.recallio.platform.domain.ResourceNotFoundException;
import com.recallio.platform.domain.TooManyRequestsException;
import java.util.UUID;

/** Les refus du module live, chacun avec son code d'erreur stable. */
public final class LiveExceptions {

    private LiveExceptions() {}

    /**
     * La partie n'existe pas (ou plus), appartient à un groupe dont l'appelant n'est pas membre, ou est une partie à code
     * qu'il n'a pas rejointe.
     */
    public static final class LiveGameNotFoundException extends ResourceNotFoundException {

        public static final String CODE = "live.game-not-found";

        public LiveGameNotFoundException(UUID gameId) {
            super(CODE, "Aucune partie " + gameId + " parmi celles que tu peux rejoindre.");
        }
    }

    /** Un groupe a au plus une partie ouverte : on rejoint celle qui existe plutôt que d'en lancer une autre. */
    public static final class LiveGameAlreadyOpenException extends ConflictException {

        public static final String CODE = "live.game-already-open";

        public LiveGameAlreadyOpenException() {
            super(CODE, "Une partie live est déjà ouverte dans ce groupe : rejoins-la.");
        }
    }

    /** L'instance a atteint sa limite de parties simultanées : un refus temporaire. */
    public static final class TooManyLiveGamesException extends ConflictException {

        public static final String CODE = "live.too-many-games";

        public TooManyLiveGamesException() {
            super(CODE, "Trop de parties live sont en cours : réessaie dans quelques minutes.");
        }
    }

    public static final class LiveGameFullException extends ConflictException {

        public static final String CODE = "live.game-full";

        public LiveGameFullException(int limit) {
            super(CODE, "Cette partie compte déjà " + limit + " joueurs, le maximum.");
        }
    }

    public static final class HostOnlyException extends ForbiddenException {

        public static final String CODE = "live.host-only";

        public HostOnlyException() {
            super(CODE, "Seul l'hôte de la partie peut faire cela.");
        }
    }

    public static final class LiveGameStartedException extends ConflictException {

        public static final String CODE = "live.already-started";

        public LiveGameStartedException() {
            super(CODE, "La partie a déjà démarré.");
        }
    }

    /** On répond depuis la page de la partie, une fois connecté : sinon on ne voit pas la question. */
    public static final class NotInGameException extends ConflictException {

        public static final String CODE = "live.not-in-game";

        public NotInGameException() {
            super(CODE, "Rejoins la partie pour répondre.");
        }
    }

    public static final class RoundClosedException extends ConflictException {

        public static final String CODE = "live.round-closed";

        public RoundClosedException() {
            super(CODE, "Cette question n'attend plus de réponse.");
        }
    }

    public static final class NotEnoughQuestionsException extends DomainException {

        public static final String CODE = "live.not-enough-questions";

        public NotEnoughQuestionsException(int available, int minimum) {
            super(
                    CODE,
                    "Ce sujet ne compte que " + available + " questions à choix dans les thèmes du groupe ; il en faut"
                            + " au moins "
                            + minimum + " pour une partie.");
        }

        private NotEnoughQuestionsException(String detail) {
            super(CODE, detail);
        }

        /** Pour une partie à code : ses sujets, ensemble, n'ont pas de quoi faire une partie. */
        public static NotEnoughQuestionsException inSubjects(int available, int minimum) {
            return new NotEnoughQuestionsException("Les sujets choisis ne comptent que " + available
                    + " questions à choix ; il en faut au moins " + minimum + " pour une partie.");
        }
    }

    /** Une partie porte sur l'un des sujets choisis pour le groupe (ADR 0017). */
    public static final class SubjectNotInGroupException extends DomainException {

        public static final String CODE = "live.subject-not-in-group";

        public SubjectNotInGroupException(String subjectSlug) {
            super(CODE, "Le sujet « " + subjectSlug + " » ne fait pas partie des sujets du groupe.");
        }
    }

    /**
     * Le code ne mène à aucune salle d'attente (ADR 0080) : inconnu, mal formé, expiré, ou d'une partie déjà commencée.
     * La même réponse dans tous les cas : elle ne dit pas lequel.
     */
    public static final class GameCodeUnknownException extends ResourceNotFoundException {

        public static final String CODE = "live.game-code-unknown";

        public GameCodeUnknownException() {
            super(CODE, "Ce code ne mène à aucune partie ouverte. Vérifie-le avec la personne qui t'invite.");
        }
    }

    /** Trop de codes ratés : le compte attend la fin de sa fenêtre, même avec un bon code (ADR 0080). */
    public static final class TooManyCodeAttemptsException extends TooManyRequestsException {

        public static final String CODE = "live.too-many-code-attempts";

        public TooManyCodeAttemptsException() {
            super(CODE, "Tu as essayé trop de codes. Réessaie dans quelques minutes.");
        }
    }

    /**
     * Trop de codes ratés sans compte, tous visiteurs confondus (ADR 0082) : le serveur ne connaît pas les adresses, il
     * ne sait donc pas qui essaie. Plus personne n'entre sans compte jusqu'à la fin de la fenêtre ; les comptes ne sont
     * pas touchés.
     */
    public static final class TooManyGuestAttemptsException extends TooManyRequestsException {

        public static final String CODE = "live.too-many-guest-attempts";

        public TooManyGuestAttemptsException() {
            super(
                    CODE,
                    "Trop de codes ont été essayés sans compte ces dernières minutes. Réessaie dans quelques minutes,"
                            + " ou connecte-toi pour rejoindre la partie.");
        }
    }

    /** Le pseudo d'un invité est obligatoire, court, fait de lettres et de chiffres (ADR 0082). */
    public static final class InvalidGuestNameException extends DomainException {

        public static final String CODE = "live.guest-name-invalid";

        public InvalidGuestNameException() {
            super(
                    CODE,
                    "Choisis un pseudo de 1 à " + GuestName.MAX_LENGTH
                            + " caractères, fait de lettres et de chiffres.");
        }
    }

    /** Un compte n'ouvre que quelques parties à code à la fois (ADR 0080). */
    public static final class TooManyHostedGamesException extends ConflictException {

        public static final String CODE = "live.too-many-hosted-games";

        public TooManyHostedGamesException(int limit) {
            super(CODE, "Tu as déjà " + limit + " parties ouvertes : termine-en une avant d'en créer une autre.");
        }
    }

    /** Une partie à code porte sur des sujets publiés : tous ses joueurs doivent pouvoir les voir. */
    public static final class SubjectNotAvailableException extends DomainException {

        public static final String CODE = "live.subject-not-available";

        public SubjectNotAvailableException(String subjectSlug) {
            super(CODE, "Le sujet « " + subjectSlug + " » n'existe pas, ou n'est pas encore publié.");
        }
    }

    /** Les réglages et la revanche n'existent que pour une partie à code : celle d'un groupe suit son groupe. */
    public static final class NotACodeGameException extends DomainException {

        public static final String CODE = "live.not-a-code-game";

        public NotACodeGameException() {
            super(CODE, "Cette partie est celle d'un groupe : ses réglages sont ceux du groupe.");
        }
    }

    public static final class GameNotFinishedException extends ConflictException {

        public static final String CODE = "live.game-not-finished";

        public GameNotFinishedException() {
            super(CODE, "La partie n'est pas terminée : tu pourras rejouer une fois le classement affiché.");
        }
    }

    /** Un hôte qui présente ne joue pas : sans personne d'autre, il n'y a pas de partie. */
    public static final class NoPlayersException extends ConflictException {

        public static final String CODE = "live.no-players";

        public NoPlayersException() {
            super(CODE, "Personne n'a encore rejoint la partie : attends un joueur, ou joue toi-même.");
        }
    }
}
