package com.recallio.friend.application;

import com.recallio.friend.domain.FriendExceptions.InvalidFriendInvitationException;
import com.recallio.friend.domain.FriendExceptions.InviterHasTooManyFriendsException;
import com.recallio.friend.domain.FriendExceptions.OwnFriendInvitationException;
import com.recallio.friend.domain.FriendExceptions.TooManyFriendsException;
import com.recallio.friend.domain.FriendExceptions.TooManyInvitationAttemptsException;
import com.recallio.friend.domain.FriendInvitation;
import com.recallio.friend.domain.FriendInvitationRepository;
import com.recallio.friend.domain.FriendInvitationToken;
import com.recallio.friend.domain.Friendship;
import com.recallio.friend.domain.FriendshipRepository;
import com.recallio.friend.domain.InvitationAttemptRepository;
import com.recallio.platform.domain.IdGenerator;
import com.recallio.platform.domain.PersonalData;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.jboss.logging.Logger;

/**
 * Cas d'usage : le lien d'invitation d'un utilisateur, et l'amitié qu'il ouvre (ADR 0081). On ne devient amis que par
 * ce lien : il n'y a ni recherche, ni annuaire.
 *
 * <p>Un lien qui ne marche pas donne toujours la même erreur, et compte comme un essai raté du compte. Ni le jeton ni
 * son empreinte, ni un nom, ne sont écrits dans un log.
 */
@ApplicationScoped
public class FriendInvitationService {

    private static final Logger LOG = Logger.getLogger(FriendInvitationService.class);

    private final FriendInvitationRepository invitations;
    private final FriendshipRepository friendships;
    private final InvitationAttemptRepository attempts;
    private final UserDirectory directory;
    private final IdGenerator idGenerator;
    private final Clock clock;

    public FriendInvitationService(
            FriendInvitationRepository invitations,
            FriendshipRepository friendships,
            InvitationAttemptRepository attempts,
            UserDirectory directory,
            IdGenerator idGenerator,
            Clock clock) {
        this.invitations = invitations;
        this.friendships = friendships;
        this.attempts = attempts;
        this.directory = directory;
        this.idGenerator = idGenerator;
        this.clock = clock;
    }

    /** Le lien en cours de l'utilisateur ; vide s'il n'en a pas, ou s'il a expiré. Le jeton, lui, ne se relit pas. */
    @Transactional(Transactional.TxType.SUPPORTS)
    public Optional<FriendInvitation> current(UserRef me) {
        Instant now = clock.instant();
        return invitations.ofInviter(me.id()).filter(invitation -> invitation.isActiveAt(now));
    }

    /**
     * Crée le lien de l'utilisateur. S'il en avait un, celui-ci le remplace : l'ancien ne marche plus. Le jeton n'est
     * rendu qu'ici.
     */
    @Transactional
    public CreatedInvitation create(UserRef me) {
        FriendInvitationToken token = FriendInvitationToken.generate();
        FriendInvitation invitation = FriendInvitation.create(me.id(), clock.instant());
        invitations.replace(invitation, token.fingerprint());
        return new CreatedInvitation(token, invitation);
    }

    /** Révoque le lien de l'utilisateur ; sans effet s'il n'en a pas. Les amitiés déjà ouvertes restent. */
    @Transactional
    public void revoke(UserRef me) {
        invitations.revoke(me.id());
    }

    /**
     * Qui invite, sans rien accepter : l'écran le montre avant de demander d'accepter. Un essai raté compte comme à
     * l'acceptation, sinon cette route servirait à essayer des liens.
     *
     * @throws TooManyInvitationAttemptsException si le compte a épuisé ses essais de l'heure
     * @throws InvalidFriendInvitationException si le lien est inconnu, mal formé, expiré, révoqué ou remplacé
     * @throws OwnFriendInvitationException si c'est son propre lien
     */
    // Un essai raté s'enregistre dans la transaction que l'exception termine : elle ne doit pas l'annuler.
    @Transactional(dontRollbackOn = InvalidFriendInvitationException.class)
    public Preview check(UserRef me, String input) {
        Instant now = clock.instant();
        refuseIfBlocked(me, now);
        Optional<FriendInvitation> found =
                FriendInvitationToken.parse(input).flatMap(token -> invitations.find(token.fingerprint()));
        UUID inviterId = usable(found, me, now).inviterId();
        return new Preview(
                nameOf(inviterId), friendships.between(me.id(), inviterId).isPresent());
    }

    /**
     * Accepte l'invitation : l'amitié est réciproque aussitôt. Déjà amis, rien ne change.
     *
     * @throws TooManyInvitationAttemptsException si le compte a épuisé ses essais de l'heure
     * @throws InvalidFriendInvitationException si le lien est inconnu, mal formé, expiré, révoqué ou remplacé
     * @throws OwnFriendInvitationException si c'est son propre lien
     * @throws TooManyFriendsException si l'utilisateur a déjà le nombre maximal d'amis
     * @throws InviterHasTooManyFriendsException si c'est celui qui invite qui l'a
     */
    @Transactional(dontRollbackOn = InvalidFriendInvitationException.class)
    public Accepted accept(UserRef me, String input) {
        Instant now = clock.instant();
        refuseIfBlocked(me, now);
        // Le lien est verrouillé : deux personnes qui l'ouvrent au même moment passent l'une après l'autre, et la
        // limite d'amis de celui qui invite n'est pas dépassée.
        Optional<FriendInvitation> found =
                FriendInvitationToken.parse(input).flatMap(token -> invitations.lock(token.fingerprint()));
        UUID inviterId = usable(found, me, now).inviterId();
        String inviterName = nameOf(inviterId);

        Optional<Friendship> existing = friendships.between(me.id(), inviterId);
        if (existing.isPresent()) {
            return new Accepted(existing.get(), inviterName, false);
        }
        if (friendships.count(me.id()) >= Friendship.MAX_FRIENDS) {
            throw new TooManyFriendsException();
        }
        if (friendships.count(inviterId) >= Friendship.MAX_FRIENDS) {
            throw new InviterHasTooManyFriendsException();
        }
        Friendship friendship = new Friendship(idGenerator.newId(), me.id(), inviterId, now);
        if (!friendships.create(friendship.id(), me.id(), inviterId, now)) {
            // Les deux se sont acceptés l'un l'autre au même instant : l'amitié de l'autre requête est la bonne.
            return new Accepted(friendships.between(me.id(), inviterId).orElseThrow(), inviterName, false);
        }
        LOG.infof("L'amitié %s est créée", friendship.id());
        return new Accepted(friendship, inviterName, true);
    }

    private void refuseIfBlocked(UserRef me, Instant now) {
        if (attempts.isBlocked(me.id(), now)) {
            throw new TooManyInvitationAttemptsException();
        }
    }

    /** Le lien, s'il marche pour ce compte ; sinon l'essai raté est compté. */
    private FriendInvitation usable(Optional<FriendInvitation> found, UserRef me, Instant now) {
        FriendInvitation invitation = found.filter(candidate -> candidate.isActiveAt(now))
                .orElseThrow(() -> {
                    attempts.recordFailure(me.id(), now);
                    return new InvalidFriendInvitationException();
                });
        if (invitation.inviterId().equals(me.id())) {
            throw new OwnFriendInvitationException();
        }
        return invitation;
    }

    private String nameOf(UUID userId) {
        return directory.displayNames(List.of(userId)).getOrDefault(userId, PersonalData.DELETED_ACCOUNT_NAME);
    }

    /** @param token le jeton du lien : il ne sera plus jamais rendu */
    public record CreatedInvitation(FriendInvitationToken token, FriendInvitation invitation) {}

    /**
     * Ce que voit celui qui ouvre un lien : le nom affiché de celui qui l'invite, rien d'autre.
     *
     * @param alreadyFriends vrai s'ils sont déjà amis : accepter ne changerait rien
     */
    public record Preview(String inviterName, boolean alreadyFriends) {}

    /**
     * @param friendName le nom affiché du nouvel ami
     * @param created faux s'ils étaient déjà amis
     */
    public record Accepted(Friendship friendship, String friendName, boolean created) {}
}
