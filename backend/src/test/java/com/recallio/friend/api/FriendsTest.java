package com.recallio.friend.api;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;

import com.recallio.friend.FriendFixtures;
import com.recallio.friend.application.FriendInvitationService;
import com.recallio.friend.application.FriendService;
import com.recallio.friend.domain.FriendExceptions.InvalidFriendInvitationException;
import com.recallio.friend.domain.FriendExceptions.InviterHasTooManyFriendsException;
import com.recallio.friend.domain.FriendInvitation;
import com.recallio.friend.domain.FriendInvitationToken;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.friend.domain.Friendship;
import com.recallio.friend.domain.InvitationAttempts;
import com.recallio.user.UserRef;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.quarkus.test.security.oidc.Claim;
import io.quarkus.test.security.oidc.OidcSecurity;
import io.restassured.http.ContentType;
import io.restassured.response.ValidatableResponse;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

/**
 * Les amis (ADR 0081) : le lien d'invitation, l'amitié, la série à deux et la ligue de la semaine. L'utilisateur connecté
 * est en UTC ; les autres comptes sont créés par {@link FriendFixtures} et agissent par les services.
 */
@QuarkusTest
class FriendsTest {

    private static final String FRIENDS = "/api/v1/me/friends";
    private static final String LEAGUE = FRIENDS + "/league";
    private static final String INVITATION = "/api/v1/me/friend-invitation";
    private static final String CHECKS = INVITATION + "/checks";

    private static final String INVALID = "friend.invitation-invalid";
    private static final String OWN = "friend.own-invitation";
    private static final String TOO_MANY_FRIENDS = "friend.too-many-friends";
    private static final String INVITER_FULL = "friend.inviter-has-too-many-friends";
    private static final String TOO_MANY_ATTEMPTS = "friend.too-many-invitation-attempts";
    private static final String NOT_FOUND = "friend.not-found";

    @Inject
    FriendFixtures fixtures;

    @Inject
    FriendInvitationService invitations;

    @Inject
    FriendService friendService;

    @Inject
    Clock clock;

    @Test
    void shouldRequireAuthentication() {
        given().get(FRIENDS).then().statusCode(401);
        given().get(LEAGUE).then().statusCode(401);
        given().delete(FRIENDS + "/" + UUID.randomUUID()).then().statusCode(401);
        post(FRIENDS, "x").statusCode(401);
        given().get(INVITATION).then().statusCode(401);
        given().post(INVITATION).then().statusCode(401);
        given().delete(INVITATION).then().statusCode(401);
        post(CHECKS, "x").statusCode(401);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-none"))
    void shouldSayThatThereIsNoFriendYet() {
        FriendWeek week = FriendWeek.containing(fixtures.today(me()));

        given().get(FRIENDS)
                .then()
                .statusCode(200)
                .body("friends", empty())
                .body("maxFriends", is(Friendship.MAX_FRIENDS))
                .body("weekStart", equalTo(week.monday().toString()))
                .body("weekEnd", equalTo(week.sunday().toString()));
        // Sans ami, pas de ligue : l'écran dit d'inviter quelqu'un.
        given().get(LEAGUE)
                .then()
                .statusCode(200)
                .body("entries", empty())
                .body("weekStart", equalTo(week.monday().toString()));
        given().get(INVITATION).then().statusCode(200).body("active", is(false)).body("expiresAt", nullValue());
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "friends-link"), @Claim(key = "name", value = "Sacha")})
    void shouldCreateReplaceAndRevokeTheInvitationLink() {
        UserRef me = me();
        UserRef lina = fixtures.someone("Lina", "UTC");
        Instant before = clock.instant();

        String first = given().post(INVITATION)
                .then()
                .statusCode(201)
                .body("token", matchesPattern("[A-Za-z0-9_-]{32}"))
                .extract()
                .path("token");
        String expiresAt = given().get(INVITATION)
                .then()
                .statusCode(200)
                .body("active", is(true))
                .extract()
                .path("expiresAt");
        assertThat(Instant.parse(expiresAt))
                .isBetween(
                        before.plus(FriendInvitation.VALIDITY),
                        before.plus(FriendInvitation.VALIDITY).plus(Duration.ofMinutes(5)));
        // La base ne garde que l'empreinte du jeton.
        assertThat(fixtures.count(
                        "select count(*) from friend_invitation where user_id = :id and token_hash = :hash",
                        Map.of("id", me.id(), "hash", new FriendInvitationToken(first).fingerprint())))
                .isOne();
        assertThat(fixtures.count(
                        "select count(*) from friend_invitation where token_hash = :token", Map.of("token", first)))
                .isZero();
        assertThat(invitations.check(lina, first).inviterName()).isEqualTo("Sacha");

        // Un nouveau lien remplace l'ancien : un seul à la fois.
        String second =
                given().post(INVITATION).then().statusCode(201).extract().path("token");
        assertThat(second).isNotEqualTo(first);
        assertThatThrownBy(() -> invitations.check(lina, first)).isInstanceOf(InvalidFriendInvitationException.class);
        assertThat(invitations.check(lina, second).alreadyFriends()).isFalse();
        assertThat(fixtures.count("select count(*) from friend_invitation where user_id = :id", Map.of("id", me.id())))
                .isOne();

        // Révoqué, il ne marche plus ; révoquer deux fois ne fait rien de plus.
        given().delete(INVITATION).then().statusCode(204);
        given().delete(INVITATION).then().statusCode(204);
        given().get(INVITATION).then().statusCode(200).body("active", is(false));
        assertThatThrownBy(() -> invitations.accept(lina, second)).isInstanceOf(InvalidFriendInvitationException.class);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "friends-accept"), @Claim(key = "name", value = "Sacha")})
    void shouldBecomeFriendsOnBothSidesThroughALink() {
        UserRef me = me();
        UserRef lina = fixtures.someone("Lina", "UTC");
        String link = fixtures.linkOf(lina);

        // Qui ouvre le lien voit qui l'invite : son nom affiché, rien d'autre.
        post(CHECKS, link)
                .statusCode(200)
                .body("inviterName", equalTo("Lina"))
                .body("alreadyFriends", is(false))
                .body("size()", is(2));
        given().get(FRIENDS).then().body("friends", empty());

        String friendshipId = post(FRIENDS, link)
                .statusCode(201)
                .body("displayName", equalTo("Lina"))
                .body("created", is(true))
                .body("since", notNullValue())
                .extract()
                .path("friendshipId");

        // Réciproque dès l'acceptation, sous le même identifiant.
        given().get(FRIENDS)
                .then()
                .statusCode(200)
                .body("friends.friendshipId", contains(friendshipId))
                .body("friends.displayName", contains("Lina"));
        assertThat(friendService.friends(lina).friends()).singleElement().satisfies(friend -> {
            assertThat(friend.displayName()).isEqualTo("Sacha");
            assertThat(friend.friendship().id()).hasToString(friendshipId);
        });

        // Déjà amis : sans effet, et le lien marche encore pour d'autres.
        post(CHECKS, link).statusCode(200).body("alreadyFriends", is(true));
        post(FRIENDS, link)
                .statusCode(200)
                .body("friendshipId", equalTo(friendshipId))
                .body("created", is(false));
        assertThat(fixtures.count("select count(*) from friendship_member where user_id = :id", Map.of("id", me.id())))
                .isOne();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        assertThat(invitations.accept(hugo, link).created()).isTrue();
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-shown"))
    void shouldShowOfAFriendNothingButTheirNameAndHeldDays() {
        UserRef lina = fixtures.someone("Lina", "UTC");
        fixtures.befriend(lina, me());

        given().get(FRIENDS)
                .then()
                .statusCode(200)
                .body(
                        "friends[0].keySet()",
                        containsInAnyOrder("friendshipId", "displayName", "since", "duoStreak", "week", "heldDays"))
                .body("friends[0].duoStreak.keySet()", containsInAnyOrder("days", "meDoneToday", "friendDoneToday"));
        given().get(LEAGUE)
                .then()
                .statusCode(200)
                .body(
                        "entries[0].keySet()",
                        containsInAnyOrder("rank", "displayName", "me", "friendshipId", "week", "heldDays"));
        // L'identifiant du compte de l'ami ne sort nulle part.
        assertThat(given().get(FRIENDS).asString()).doesNotContain(lina.id().toString());
        assertThat(given().get(LEAGUE).asString()).doesNotContain(lina.id().toString());
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-invalid"))
    void shouldGiveTheSameErrorForAnUnknownMalformedExpiredOrRevokedLink() {
        UserRef me = me();
        String unknown = FriendInvitationToken.generate().value();
        UserRef late = fixtures.someone("Tard", "UTC");
        String expired = fixtures.linkOf(late);
        fixtures.execute(
                "update friend_invitation set expires_at = :at where user_id = :id",
                Map.of("at", clock.instant().minusSeconds(1), "id", late.id()));
        UserRef gone = fixtures.someone("Parti", "UTC");
        String revoked = fixtures.linkOf(gone);
        invitations.revoke(gone);
        UserRef again = fixtures.someone("Encore", "UTC");
        String replaced = fixtures.linkOf(again);
        fixtures.linkOf(again);

        List<String> refusals = new ArrayList<>();
        for (String token : List.of(unknown, "pas-un-jeton", expired, revoked, replaced)) {
            refusals.add(post(FRIENDS, token)
                    .statusCode(422)
                    .contentType("application/problem+json")
                    .body("code", equalTo(INVALID))
                    .extract()
                    .asString());
            refusals.add(post(CHECKS, token).statusCode(422).extract().asString());
        }

        // Rien ne distingue un lien qui n'a jamais existé d'un lien qui ne marche plus.
        assertThat(refusals).hasSize(10).containsOnly(refusals.getFirst());
        assertThat(refusals.getFirst()).doesNotContain(unknown).contains("Ce lien d'invitation ne marche pas");
        given().get(FRIENDS).then().body("friends", empty());
        assertThat(fixtures.count(
                        "select failures from friend_invitation_attempt where user_id = :id", Map.of("id", me.id())))
                .isEqualTo(10);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-validation"))
    void shouldRefuseARequestWithoutAToken() {
        given().contentType(ContentType.JSON)
                .body(Map.of())
                .post(FRIENDS)
                .then()
                .statusCode(400)
                .body("code", equalTo("validation.failed"));
        post(CHECKS, " ").statusCode(400).body("code", equalTo("validation.failed"));
        post(FRIENDS, "A".repeat(FriendInvitationToken.MAX_INPUT_LENGTH + 1))
                .statusCode(400)
                .body("code", equalTo("validation.failed"));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-self"))
    void shouldRefuseToBefriendOneself() {
        UserRef me = me();
        String mine = given().post(INVITATION).then().statusCode(201).extract().path("token");

        post(CHECKS, mine).statusCode(409).body("code", equalTo(OWN));
        post(FRIENDS, mine).statusCode(409).body("code", equalTo(OWN));

        given().get(FRIENDS).then().body("friends", empty());
        // Ce n'est pas un essai raté : le lien existe, et c'est le sien.
        assertThat(fixtures.count(
                        "select count(*) from friend_invitation_attempt where user_id = :id", Map.of("id", me.id())))
                .isZero();
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-attempts"))
    void shouldBlockAnAccountAfterTenFailedLinksInTheHour() {
        UserRef me = me();
        String valid = fixtures.linkOf(fixtures.someone("Lina", "UTC"));

        for (int attempt = 1; attempt <= InvitationAttempts.MAX_FAILURES; attempt++) {
            String guess = FriendInvitationToken.generate().value();
            // Les deux routes comptent : sinon l'une servirait à essayer pour l'autre.
            post(attempt % 2 == 0 ? CHECKS : FRIENDS, guess).statusCode(422).body("code", equalTo(INVALID));
        }

        // Même un lien valide est refusé : sinon la limite n'arrêterait rien.
        post(FRIENDS, valid)
                .statusCode(429)
                .contentType("application/problem+json")
                .body("code", equalTo(TOO_MANY_ATTEMPTS));
        post(CHECKS, valid).statusCode(429).body("code", equalTo(TOO_MANY_ATTEMPTS));
        given().get(FRIENDS).then().body("friends", empty());

        // Une heure plus tard, d'après l'horloge : la fenêtre est finie.
        fixtures.execute(
                "update friend_invitation_attempt set window_started_at = :at where user_id = :id",
                Map.of("at", clock.instant().minus(InvitationAttempts.WINDOW).minusSeconds(1), "id", me.id()));

        post(FRIENDS, FriendInvitationToken.generate().value()).statusCode(422);
        assertThat(fixtures.count(
                        "select failures from friend_invitation_attempt where user_id = :id", Map.of("id", me.id())))
                .isOne();
        post(FRIENDS, valid).statusCode(201).body("created", is(true));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-limit"))
    void shouldRefuseAFriendBeyondTheMaximum() {
        UserRef me = me();
        UserRef popular = fixtures.someone("Très entourée", "UTC");
        manyFriends(popular, Friendship.MAX_FRIENDS);
        String fullLink = fixtures.linkOf(popular);

        // Celle qui invite a déjà tous ses amis.
        post(FRIENDS, fullLink).statusCode(409).body("code", equalTo(INVITER_FULL));

        // Un de moins : il reste une place.
        manyFriends(me, Friendship.MAX_FRIENDS - 1);
        String link = fixtures.linkOf(fixtures.someone("Lina", "UTC"));
        post(FRIENDS, link).statusCode(201);
        given().get(FRIENDS).then().statusCode(200).body("friends", hasSize(Friendship.MAX_FRIENDS));

        // La place suivante n'existe pas.
        String oneTooMany = fixtures.linkOf(fixtures.someone("Hugo", "UTC"));
        post(FRIENDS, oneTooMany)
                .statusCode(409)
                .contentType("application/problem+json")
                .body("code", equalTo(TOO_MANY_FRIENDS));
        assertThat(fixtures.count("select count(*) from friendship_member where user_id = :id", Map.of("id", me.id())))
                .isEqualTo(Friendship.MAX_FRIENDS);
    }

    /** Six personnes ouvrent en même temps le lien de quelqu'un à qui il reste deux places : deux y arrivent. */
    @Test
    void shouldNeverExceedTheFriendsOfTheInviterUnderConcurrency() throws Exception {
        UserRef popular = fixtures.someone("Très entourée", "UTC");
        manyFriends(popular, Friendship.MAX_FRIENDS - 2);
        String link = fixtures.linkOf(popular);
        List<UserRef> guests = new ArrayList<>();
        for (int guest = 0; guest < 6; guest++) {
            guests.add(fixtures.someone("Invité " + guest, "UTC"));
        }
        AtomicInteger next = new AtomicInteger();

        List<Object> outcomes =
                concurrently(guests.size(), () -> invitations.accept(guests.get(next.getAndIncrement()), link));

        assertThat(outcomes)
                .filteredOn(FriendInvitationService.Accepted.class::isInstance)
                .hasSize(2);
        assertThat(outcomes)
                .filteredOn(InviterHasTooManyFriendsException.class::isInstance)
                .hasSize(4);
        assertThat(fixtures.count(
                        "select count(*) from friendship_member where user_id = :id", Map.of("id", popular.id())))
                .isEqualTo(Friendship.MAX_FRIENDS);
    }

    /** Le même compte ouvre deux fois le même lien en même temps : une seule amitié. */
    @Test
    void shouldCreateOneFriendshipForAnAccountThatAcceptsTwiceAtOnce() throws Exception {
        UserRef lina = fixtures.someone("Lina", "UTC");
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        String link = fixtures.linkOf(lina);

        List<Object> outcomes = concurrently(6, () -> invitations.accept(hugo, link));

        assertThat(outcomes)
                .allMatch(FriendInvitationService.Accepted.class::isInstance)
                .filteredOn(outcome -> ((FriendInvitationService.Accepted) outcome).created())
                .hasSize(1);
        assertThat(fixtures.count(
                        "select count(*) from friendship_member where user_id = :id", Map.of("id", hugo.id())))
                .isOne();
        assertThat(fixtures.count(
                        "select count(*) from friendship_member where user_id = :id", Map.of("id", lina.id())))
                .isOne();
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-remove"))
    void shouldRemoveAFriendOnBothSides() {
        UserRef me = me();
        UserRef lina = fixtures.someone("Lina", "UTC");
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID withLina = fixtures.befriend(lina, me);
        fixtures.befriend(hugo, me);

        given().delete(FRIENDS + "/" + withLina).then().statusCode(204);

        given().get(FRIENDS).then().statusCode(200).body("friends.displayName", contains("Hugo"));
        assertThat(friendService.friends(lina).friends()).isEmpty();
        assertThat(friendService.friends(hugo).friends()).hasSize(1);
        // Retirée, l'amitié n'existe plus : la retirer de nouveau ne trouve rien.
        given().delete(FRIENDS + "/" + withLina).then().statusCode(404).body("code", equalTo(NOT_FOUND));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-outsider"))
    void shouldNotTouchAFriendshipBetweenOthers() {
        UserRef lina = fixtures.someone("Lina", "UTC");
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID theirs = fixtures.befriend(lina, hugo);
        fixtures.held(lina, fixtures.today(lina));

        given().delete(FRIENDS + "/" + theirs)
                .then()
                .statusCode(404)
                .contentType("application/problem+json")
                .body("code", equalTo(NOT_FOUND));
        given().delete(FRIENDS + "/" + UUID.randomUUID()).then().statusCode(404).body("code", equalTo(NOT_FOUND));

        // Qui n'est pas leur ami ne lit rien d'eux.
        given().get(FRIENDS).then().statusCode(200).body("friends", empty());
        given().get(LEAGUE).then().statusCode(200).body("entries", empty());
        assertThat(friendService.friends(lina).friends()).hasSize(1);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "friends-streak"))
    void shouldCountTheDuoStreakEachInTheirOwnTimezone() {
        UserRef me = me();
        // À midi UTC, c'est déjà demain à Auckland.
        UserRef lina = fixtures.someone("Lina", "Pacific/Auckland");
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UserRef malo = fixtures.someone("Malo", "UTC");
        fixtures.befriend(lina, me);
        fixtures.befriend(hugo, me);
        fixtures.befriend(malo, me);
        LocalDate today = fixtures.today(me);
        assertThat(fixtures.today(lina)).isEqualTo(today.plusDays(1));

        // J'ai tenu aujourd'hui et les trois jours d'avant.
        for (int daysAgo = 0; daysAgo <= 3; daysAgo++) {
            fixtures.held(me, today.minusDays(daysAgo));
        }
        // Lina a tenu les trois mêmes jours du calendrier, pas encore son aujourd'hui, qui est mon demain.
        for (int daysAgo = 0; daysAgo <= 2; daysAgo++) {
            fixtures.held(lina, today.minusDays(daysAgo));
        }
        // Hugo a manqué hier : seule compte la journée d'aujourd'hui.
        fixtures.held(hugo, today);
        fixtures.held(hugo, today.minusDays(2));
        // Malo a révisé hier sans atteindre son objectif : ce n'est pas un jour tenu.
        fixtures.activity(malo, today.minusDays(1), 1, false);

        given().get(FRIENDS)
                .then()
                .statusCode(200)
                // La plus longue série d'abord : c'est elle que l'écran met en avant.
                .body("friends.displayName", contains("Lina", "Hugo", "Malo"))
                .body("friends.duoStreak.days", contains(3, 1, 0))
                .body("friends.duoStreak.meDoneToday", contains(true, true, true))
                .body("friends.duoStreak.friendDoneToday", contains(false, true, false));

        // Vue par Lina, la même série : son jour reste à faire, le mien est fait.
        assertThat(friendService.friends(lina).friends()).singleElement().satisfies(friend -> {
            assertThat(friend.streak().days()).isEqualTo(3);
            assertThat(friend.streak().meDoneToday()).isFalse();
            assertThat(friend.streak().friendDoneToday()).isTrue();
        });
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "friends-league"), @Claim(key = "name", value = "Sacha")})
    void shouldRankTheLeagueOnHeldDaysOnly() {
        UserRef me = me();
        UserRef ines = fixtures.someone("Inès", "UTC");
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UserRef malo = fixtures.someone("Malo", "UTC");
        fixtures.befriend(ines, me);
        UUID withHugo = fixtures.befriend(hugo, me);
        fixtures.befriend(malo, me);
        FriendWeek week = FriendWeek.containing(fixtures.today(me));
        LocalDate monday = week.monday();

        // Inès tient trois jours ; Hugo et moi deux, moi avec vingt fois plus de cartes ; Malo révise sans tenir.
        fixtures.held(ines, monday);
        fixtures.held(ines, monday.plusDays(1));
        fixtures.held(ines, monday.plusDays(3));
        fixtures.activity(me, monday, 200, true);
        fixtures.activity(me, monday.plusDays(2), 200, true);
        fixtures.held(hugo, monday.plusDays(1));
        fixtures.held(hugo, monday.plusDays(6));
        fixtures.activity(malo, monday, 1, false);
        // La semaine d'avant ne compte pas.
        fixtures.held(malo, monday.minusDays(1));
        fixtures.held(malo, monday.minusDays(2));

        given().get(LEAGUE)
                .then()
                .statusCode(200)
                .body("weekStart", equalTo(monday.toString()))
                .body("weekEnd", equalTo(week.sunday().toString()))
                // Ni l'XP ni le nombre de cartes ne départagent : Hugo et moi partageons le rang 2.
                .body("entries.rank", contains(1, 2, 2, 4))
                .body("entries.displayName", contains("Inès", "Hugo", "Sacha", "Malo"))
                .body("entries.heldDays", contains(3, 2, 2, 0))
                .body("entries.me", contains(false, false, true, false))
                .body("entries[0].week", contains(true, true, false, true, false, false, false))
                .body("entries[1].week", contains(false, true, false, false, false, false, true))
                .body("entries[1].friendshipId", equalTo(withHugo.toString()))
                .body("entries[2].friendshipId", nullValue())
                .body("entries[3].week", contains(false, false, false, false, false, false, false));

        given().get(FRIENDS)
                .then()
                .statusCode(200)
                .body("friends.find { it.displayName == 'Inès' }.heldDays", is(3))
                .body("friends.find { it.displayName == 'Malo' }.heldDays", is(0));
    }

    private UserRef me() {
        return new UserRef(
                UUID.fromString(given().get("/api/v1/me")
                        .then()
                        .statusCode(200)
                        .extract()
                        .path("id")),
                ZoneOffset.UTC);
    }

    /** Donne à ce compte autant d'amis, écrits directement en base. */
    private void manyFriends(UserRef user, int count) {
        for (int index = 0; index < count; index++) {
            UUID friendship = UUID.randomUUID();
            fixtures.execute("insert into friendship (id, created_at) values (:id, now())", Map.of("id", friendship));
            fixtures.execute("""
                    insert into friendship_member (friendship_id, user_id, friend_id)
                    values (:id, :user, :friend), (:id, :friend, :user)
                    """, Map.of("id", friendship, "user", user.id(), "friend", UUID.randomUUID()));
        }
    }

    /** Lance {@code task} sur autant de fils, tous lâchés en même temps ; rend ce que chacun a rendu, ou levé. */
    private static List<Object> concurrently(int threads, Callable<Object> task) throws Exception {
        ExecutorService executor = Executors.newFixedThreadPool(threads);
        try {
            CountDownLatch start = new CountDownLatch(1);
            List<Future<Object>> futures = new ArrayList<>();
            for (int thread = 0; thread < threads; thread++) {
                futures.add(executor.submit(() -> {
                    start.await();
                    try {
                        return task.call();
                    } catch (RuntimeException refusal) {
                        return refusal;
                    }
                }));
            }
            start.countDown();
            List<Object> outcomes = new ArrayList<>();
            for (Future<Object> future : futures) {
                outcomes.add(future.get(1, TimeUnit.MINUTES));
            }
            return outcomes;
        } finally {
            executor.shutdownNow();
        }
    }

    private static ValidatableResponse post(String path, String token) {
        return given().contentType(ContentType.JSON)
                .body(Map.of("token", token))
                .post(path)
                .then();
    }
}
