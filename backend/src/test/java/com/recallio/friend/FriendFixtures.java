package com.recallio.friend;

import com.recallio.friend.application.FriendInvitationService;
import com.recallio.user.UserRef;
import io.quarkus.narayana.jta.QuarkusTransaction;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.UUID;

/**
 * De quoi peupler les tests des amis (ADR 0081) : un test ne porte qu'une identité, les autres comptes sont écrits en
 * base et agissent par les services. L'activité s'écrit directement dans {@code daily_activity}, aux dates que
 * l'horloge de l'application donne à chacun.
 */
@ApplicationScoped
public class FriendFixtures {

    private final EntityManager entityManager;
    private final FriendInvitationService invitations;
    private final Clock clock;

    public FriendFixtures(EntityManager entityManager, FriendInvitationService invitations, Clock clock) {
        this.entityManager = entityManager;
        this.invitations = invitations;
        this.clock = clock;
    }

    /** Un autre compte, avec son profil : son nom affiché et son fuseau. */
    public UserRef someone(String displayName, String timezone) {
        UUID id = UUID.randomUUID();
        execute("""
                insert into app_user (id, oidc_subject, display_name, timezone, created_at, updated_at)
                values (:id, :subject, :name, :timezone, now(), now())
                """, Map.of("id", id, "subject", "friend-" + id, "name", displayName, "timezone", timezone));
        return new UserRef(id, ZoneId.of(timezone));
    }

    /** Le jeton d'un nouveau lien d'invitation de ce compte. */
    public String linkOf(UserRef inviter) {
        return invitations.create(inviter).token().value();
    }

    /** Rend ces deux comptes amis, par un lien ; rend l'identifiant de l'amitié. */
    public UUID befriend(UserRef inviter, UserRef invited) {
        return invitations.accept(invited, linkOf(inviter)).friendship().id();
    }

    /** L'aujourd'hui de ce compte, d'après l'horloge de l'application. */
    public LocalDate today(UserRef user) {
        return LocalDate.now(clock.withZone(user.timezone()));
    }

    /** Un jour tenu : l'objectif est atteint. */
    public void held(UserRef user, LocalDate day) {
        activity(user, day, 2, true);
    }

    public void activity(UserRef user, LocalDate day, int cardsReviewed, boolean goalReached) {
        execute("""
                insert into daily_activity (user_id, local_date, cards_reviewed, goal_reached)
                values (:id, :day, :cards, :goal)
                on conflict (user_id, local_date) do update
                    set cards_reviewed = excluded.cards_reviewed, goal_reached = excluded.goal_reached
                """, Map.of("id", user.id(), "day", day, "cards", cardsReviewed, "goal", goalReached));
    }

    public void execute(String sql, Map<String, Object> parameters) {
        QuarkusTransaction.requiringNew().run(() -> bind(sql, parameters).executeUpdate());
    }

    public long count(String sql, Map<String, Object> parameters) {
        return QuarkusTransaction.requiringNew()
                .call(() -> ((Number) bind(sql, parameters).getSingleResult()).longValue());
    }

    private Query bind(String sql, Map<String, Object> parameters) {
        Query query = entityManager.createNativeQuery(sql);
        parameters.forEach(query::setParameter);
        return query;
    }
}
