package com.recallio.friend.api;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;

import com.recallio.content.CardType;
import com.recallio.friend.FriendFixtures;
import com.recallio.friend.application.DuoQuestService;
import com.recallio.friend.domain.DuoQuest;
import com.recallio.friend.domain.DuoQuestKind;
import com.recallio.friend.domain.DuoQuestStatus;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.gamification.DuoQuestRewards;
import com.recallio.review.CardReviewed;
import com.recallio.review.TourNotionValidated;
import com.recallio.user.UserRef;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.quarkus.test.security.oidc.Claim;
import io.quarkus.test.security.oidc.OidcSecurity;
import io.restassured.http.ContentType;
import io.restassured.response.ValidatableResponse;
import jakarta.enterprise.event.Event;
import jakarta.inject.Inject;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/**
 * La quête à deux (ADR 0081). L'utilisateur connecté est en UTC ; son ami agit par le service. L'activité de la semaine
 * est écrite en base, puis une révision ou une leçon est publiée comme le fait le module review.
 */
@QuarkusTest
class DuoQuestsTest {

    private static final String QUESTS = "/api/v1/me/duo-quests";

    private static final String NOT_FOUND = "friend.duo-quest-not-found";
    private static final String FRIEND_NOT_FOUND = "friend.not-found";
    private static final String ALREADY_RUNNING = "friend.duo-quest-already-running";
    private static final String OVER = "friend.duo-quest-over";
    private static final String COMPLETED = "friend.duo-quest-completed";

    @Inject
    FriendFixtures fixtures;

    @Inject
    DuoQuestService quests;

    @Inject
    DuoQuestRewards rewards;

    @Inject
    Event<CardReviewed> cardReviewed;

    @Inject
    Event<TourNotionValidated> notionValidated;

    @Inject
    Clock clock;

    @Test
    void shouldRequireAuthentication() {
        given().get(QUESTS).then().statusCode(401);
        propose(UUID.randomUUID(), "LESSONS").statusCode(401);
        given().put(acceptance(UUID.randomUUID())).then().statusCode(401);
        given().delete(QUESTS + "/" + UUID.randomUUID()).then().statusCode(401);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-none"))
    void shouldHaveNoQuestBeforeProposingOne() {
        FriendWeek week = FriendWeek.containing(fixtures.today(me()));

        given().get(QUESTS)
                .then()
                .statusCode(200)
                .body("quest", nullValue())
                .body("proposals", empty())
                .body("weekStart", equalTo(week.monday().toString()))
                .body("weekEnd", equalTo(week.sunday().toString()))
                .body("kinds.kind", contains("LESSONS", "REVIEWS", "HELD_DAYS"))
                .body(
                        "kinds.target",
                        contains(
                                DuoQuestKind.LESSONS.target(),
                                DuoQuestKind.REVIEWS.target(),
                                DuoQuestKind.HELD_DAYS.target()))
                .body("kinds[0].xp", is(DuoQuestKind.LESSONS.xp()));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "duo-propose"), @Claim(key = "name", value = "Sacha")})
    void shouldProposeAQuestThatTheFriendAccepts() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UserRef lina = fixtures.someone("Lina", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        UUID withLina = fixtures.befriend(lina, me);
        LocalDate today = fixtures.today(me);
        FriendWeek week = FriendWeek.containing(today);
        // Ce que chacun a fait depuis lundi comptera ; la semaine d'avant, non.
        fixtures.activity(me, week.monday(), 30, true);
        fixtures.activity(hugo, week.monday(), 12, true);
        fixtures.activity(hugo, week.monday().minusDays(1), 100, true);

        String questId = propose(withHugo, "REVIEWS")
                .statusCode(201)
                .body("friendshipId", equalTo(withHugo.toString()))
                .body("friendName", equalTo("Hugo"))
                .body("kind", equalTo("REVIEWS"))
                .body("status", equalTo("PROPOSED"))
                .body("proposedByMe", is(true))
                .body("target", is(DuoQuestKind.REVIEWS.target()))
                .body("xp", is(DuoQuestKind.REVIEWS.xp()))
                .body("weekStart", equalTo(week.monday().toString()))
                .body("weekEnd", equalTo(week.sunday().toString()))
                .body("daysLeft", is(week.daysLeftOn(today)))
                // Tant qu'Hugo n'a pas accepté, rien ne se lit de son activité.
                .body("progress", nullValue())
                .body("friendPart", nullValue())
                .extract()
                .path("id");

        given().get(QUESTS)
                .then()
                .statusCode(200)
                .body("quest.id", equalTo(questId))
                .body("quest.status", equalTo("PROPOSED"))
                .body("proposals", empty());
        // Une seule quête à la fois : j'attends la réponse d'Hugo, ou j'annule.
        propose(withLina, "LESSONS").statusCode(409).body("code", equalTo(ALREADY_RUNNING));

        // Hugo la voit dans ses propositions, sans y être engagé.
        var hugosBoard = quests.board(hugo);
        assertThat(hugosBoard.quest()).isNull();
        assertThat(hugosBoard.proposals()).singleElement().satisfies(proposal -> {
            assertThat(proposal.quest().id()).hasToString(questId);
            assertThat(proposal.friendName()).isEqualTo("Sacha");
            assertThat(proposal.proposedByMe()).isFalse();
            assertThat(proposal.progress()).isNull();
        });

        assertThat(quests.accept(hugo, UUID.fromString(questId)).quest().status())
                .isEqualTo(DuoQuestStatus.ACTIVE);

        given().get(QUESTS)
                .then()
                .statusCode(200)
                .body("quest.status", equalTo("ACTIVE"))
                .body("quest.progress", is(42))
                .body("quest.myPart", is(30))
                .body("quest.friendPart", is(12));
        assertThat(quests.board(hugo).proposals()).isEmpty();
        assertThat(Objects.requireNonNull(quests.board(hugo).quest()).progress())
                .isEqualTo(new DuoQuest.Progress(12, 30, DuoQuestKind.REVIEWS.target()));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-accept"))
    void shouldAcceptOrDeclineTheQuestOfAFriend() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UserRef lina = fixtures.someone("Lina", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        UUID withLina = fixtures.befriend(lina, me);
        UUID fromHugo =
                quests.propose(hugo, withHugo, DuoQuestKind.HELD_DAYS).quest().id();
        UUID fromLina =
                quests.propose(lina, withLina, DuoQuestKind.LESSONS).quest().id();

        given().get(QUESTS)
                .then()
                .statusCode(200)
                .body("quest", nullValue())
                .body("proposals.id", contains(fromHugo.toString(), fromLina.toString()))
                .body("proposals.friendName", contains("Hugo", "Lina"))
                .body("proposals.proposedByMe", contains(false, false));

        // Je refuse celle de Lina : elle est libre d'en proposer une autre.
        given().delete(QUESTS + "/" + fromLina).then().statusCode(204);
        assertThat(quests.board(lina).quest()).isNull();

        given().put(acceptance(fromHugo))
                .then()
                .statusCode(200)
                .body("id", equalTo(fromHugo.toString()))
                .body("status", equalTo("ACTIVE"))
                .body("proposedByMe", is(false))
                .body("progress", is(0));
        // Accepter deux fois ne change rien.
        given().put(acceptance(fromHugo)).then().statusCode(200).body("status", equalTo("ACTIVE"));

        given().get(QUESTS)
                .then()
                .statusCode(200)
                .body("quest.id", equalTo(fromHugo.toString()))
                .body("proposals", empty());

        // Engagé avec Hugo, je ne peux pas accepter une autre quête de la même semaine.
        UUID again =
                quests.propose(lina, withLina, DuoQuestKind.REVIEWS).quest().id();
        given().put(acceptance(again)).then().statusCode(409).body("code", equalTo(ALREADY_RUNNING));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-held-days"))
    void shouldAddTheHeldDaysOfBothFriends() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "Europe/Paris");
        UUID withHugo = fixtures.befriend(hugo, me);
        LocalDate monday = FriendWeek.containing(fixtures.today(me)).monday();
        fixtures.held(me, monday);
        fixtures.held(me, monday.plusDays(1));
        fixtures.held(hugo, monday);
        // Révisé sans atteindre l'objectif : pas un jour tenu.
        fixtures.activity(hugo, monday.plusDays(1), 1, false);
        UUID questId =
                quests.propose(hugo, withHugo, DuoQuestKind.HELD_DAYS).quest().id();

        given().put(acceptance(questId))
                .then()
                .statusCode(200)
                .body("status", equalTo("ACTIVE"))
                .body("progress", is(3))
                .body("myPart", is(2))
                .body("friendPart", is(1));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-done-at-acceptance"))
    void shouldCompleteAtAcceptanceWhenTheWeekAlreadyReachedTheTarget() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        LocalDate monday = FriendWeek.containing(fixtures.today(me)).monday();
        fixtures.activity(me, monday, 100, true);
        fixtures.activity(hugo, monday, 70, true);
        UUID questId =
                quests.propose(hugo, withHugo, DuoQuestKind.REVIEWS).quest().id();

        given().put(acceptance(questId))
                .then()
                .statusCode(200)
                .body("status", equalTo("COMPLETED"))
                // Le total est plafonné à l'objectif ; les parts restent ce qu'elles sont.
                .body("progress", is(DuoQuestKind.REVIEWS.target()))
                .body("myPart", is(100))
                .body("friendPart", is(70));

        // L'XP va aux deux, une fois, par le registre existant.
        assertThat(questXp(me)).isEqualTo(DuoQuestKind.REVIEWS.xp());
        assertThat(questXp(hugo)).isEqualTo(DuoQuestKind.REVIEWS.xp());
        QuarkusTransaction.requiringNew().run(() -> rewards.award(me.id(), monday, 500, clock.instant()));
        assertThat(questXp(me)).isEqualTo(DuoQuestKind.REVIEWS.xp());

        // Terminée, elle reste : ni abandon, ni seconde quête cette semaine.
        given().delete(QUESTS + "/" + questId).then().statusCode(409).body("code", equalTo(COMPLETED));
        propose(withHugo, "LESSONS").statusCode(409).body("code", equalTo(ALREADY_RUNNING));
        given().get(QUESTS).then().statusCode(200).body("quest.status", equalTo("COMPLETED"));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-review"))
    void shouldCompleteWhenAReviewReachesTheTarget() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        LocalDate today = fixtures.today(me);
        int target = DuoQuestKind.REVIEWS.target();
        fixtures.activity(me, today, 100, true);
        fixtures.activity(hugo, today, target - 102, true);
        UUID questId = UUID.fromString(
                propose(withHugo, "REVIEWS").statusCode(201).extract().path("id"));
        quests.accept(hugo, questId);

        // Une carte de plus : 149. Le module gamification compte la carte, puis la quête se relit.
        review(me);
        given().get(QUESTS).then().body("quest.status", equalTo("ACTIVE")).body("quest.progress", is(target - 1));
        assertThat(questXp(hugo)).isZero();

        // La carte qui manquait, révisée par Hugo : la quête est terminée pour les deux.
        review(hugo);
        given().get(QUESTS)
                .then()
                .body("quest.status", equalTo("COMPLETED"))
                .body("quest.progress", is(target))
                .body("quest.myPart", is(101))
                .body("quest.friendPart", is(target - 101));
        assertThat(duoQuestXp(me)).isEqualTo(DuoQuestKind.REVIEWS.xp());
        assertThat(duoQuestXp(hugo)).isEqualTo(DuoQuestKind.REVIEWS.xp());

        // Une révision de plus ne rapporte pas l'XP une seconde fois.
        review(me);
        assertThat(duoQuestXp(me)).isEqualTo(DuoQuestKind.REVIEWS.xp());
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-lessons"))
    void shouldCompleteWhenALessonReachesTheTarget() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        int target = DuoQuestKind.LESSONS.target();
        UUID questId = UUID.fromString(
                propose(withHugo, "LESSONS").statusCode(201).extract().path("id"));
        quests.accept(hugo, questId);
        // Une leçon de la semaine dernière ne compte pas.
        lesson(hugo, clock.instant().minus(Duration.ofDays(8)));
        for (int lessons = 0; lessons < target - 1; lessons++) {
            lesson(lessons % 2 == 0 ? me : hugo, clock.instant());
        }

        validated(me);
        given().get(QUESTS)
                .then()
                .body("quest.status", equalTo("ACTIVE"))
                .body("quest.progress", is(target - 1))
                .body("quest.myPart", is(target / 2))
                .body("quest.friendPart", is(target - 1 - target / 2));

        // La leçon qui manquait.
        lesson(me, clock.instant());
        validated(me);

        given().get(QUESTS).then().body("quest.status", equalTo("COMPLETED")).body("quest.progress", is(target));
        assertThat(duoQuestXp(me)).isEqualTo(DuoQuestKind.LESSONS.xp());
        assertThat(duoQuestXp(hugo)).isEqualTo(DuoQuestKind.LESSONS.xp());
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-withdraw"))
    void shouldCancelAProposalAndAbandonARunningQuest() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);

        // J'annule ma proposition : Hugo ne la voit plus, et je peux en faire une autre.
        String proposed = propose(withHugo, "LESSONS").statusCode(201).extract().path("id");
        given().delete(QUESTS + "/" + proposed).then().statusCode(204);
        assertThat(quests.board(hugo).proposals()).isEmpty();
        given().delete(QUESTS + "/" + proposed).then().statusCode(404).body("code", equalTo(NOT_FOUND));

        // Hugo abandonne la quête en cours : elle s'arrête pour les deux.
        String running = propose(withHugo, "REVIEWS").statusCode(201).extract().path("id");
        quests.accept(hugo, UUID.fromString(running));
        quests.withdraw(hugo, UUID.fromString(running));

        given().get(QUESTS).then().statusCode(200).body("quest", nullValue());
        propose(withHugo, "HELD_DAYS").statusCode(201);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-unfriend"))
    void shouldStopTheQuestWhenTheFriendshipEnds() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UserRef lina = fixtures.someone("Lina", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        UUID withLina = fixtures.befriend(lina, me);
        String questId = propose(withHugo, "REVIEWS").statusCode(201).extract().path("id");
        quests.accept(hugo, UUID.fromString(questId));

        given().delete("/api/v1/me/friends/" + withHugo).then().statusCode(204);

        // La quête part avec l'amitié, pour les deux, qui sont libres d'en commencer une autre.
        given().get(QUESTS).then().statusCode(200).body("quest", nullValue());
        assertThat(quests.board(hugo).quest()).isNull();
        assertThat(fixtures.count(
                        "select count(*) from duo_quest where id = :id", Map.of("id", UUID.fromString(questId))))
                .isZero();
        assertThat(fixtures.count(
                        "select count(*) from duo_quest_member where user_id in (:me, :hugo)",
                        Map.of("me", me.id(), "hugo", hugo.id())))
                .isZero();
        propose(withLina, "LESSONS").statusCode(201);
        // Avec quelqu'un qui n'est plus son ami, plus rien.
        propose(withHugo, "LESSONS").statusCode(404).body("code", equalTo(FRIEND_NOT_FOUND));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-outsider"))
    void shouldNotTouchAQuestBetweenOthers() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UserRef lina = fixtures.someone("Lina", "UTC");
        UUID theirs = fixtures.befriend(hugo, lina);
        UUID withHugo = fixtures.befriend(hugo, me);
        UUID theirQuest =
                quests.propose(hugo, theirs, DuoQuestKind.LESSONS).quest().id();

        given().put(acceptance(theirQuest))
                .then()
                .statusCode(404)
                .contentType("application/problem+json")
                .body("code", equalTo(NOT_FOUND));
        given().delete(QUESTS + "/" + theirQuest).then().statusCode(404).body("code", equalTo(NOT_FOUND));
        given().put(acceptance(UUID.randomUUID())).then().statusCode(404).body("code", equalTo(NOT_FOUND));
        // Une amitié qui n'est pas la mienne ne me sert à rien proposer.
        propose(theirs, "LESSONS").statusCode(404).body("code", equalTo(FRIEND_NOT_FOUND));
        given().get(QUESTS).then().body("quest", nullValue()).body("proposals", empty());

        // Celui qui propose n'accepte pas à la place de son ami.
        String mine = propose(withHugo, "REVIEWS").statusCode(201).extract().path("id");
        given().put(acceptance(UUID.fromString(mine))).then().statusCode(404).body("code", equalTo(NOT_FOUND));
        assertThat(quests.board(lina).proposals()).hasSize(1);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-over"))
    void shouldRefuseAQuestWhoseWeekIsOver() {
        UserRef me = me();
        UserRef hugo = fixtures.someone("Hugo", "UTC");
        UUID withHugo = fixtures.befriend(hugo, me);
        UUID stale = UUID.randomUUID();
        fixtures.execute(
                """
                insert into duo_quest (id, friendship_id, proposer_id, partner_id, kind, week_start, proposed_at)
                values (:id, :friendship, :hugo, :me, 'LESSONS', :weekStart, now() - interval '8 days')
                """,
                Map.of(
                        "id",
                        stale,
                        "friendship",
                        withHugo,
                        "hugo",
                        hugo.id(),
                        "me",
                        me.id(),
                        "weekStart",
                        FriendWeek.containing(fixtures.today(me)).monday().minusWeeks(1)));

        // Une proposition de la semaine passée n'est plus montrée, et ne s'accepte plus.
        given().get(QUESTS).then().statusCode(200).body("proposals", empty());
        given().put(acceptance(stale)).then().statusCode(409).body("code", equalTo(OVER));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = @Claim(key = "sub", value = "duo-validation"))
    void shouldRefuseAProposalWithoutAFriendOrAKind() {
        given().contentType(ContentType.JSON)
                .body(Map.of("kind", "LESSONS"))
                .post(QUESTS)
                .then()
                .statusCode(400)
                .body("code", equalTo("validation.failed"));
        given().contentType(ContentType.JSON)
                .body(Map.of("friendshipId", UUID.randomUUID().toString()))
                .post(QUESTS)
                .then()
                .statusCode(400)
                .body("code", equalTo("validation.failed"));
        propose(UUID.randomUUID(), "SPEED").statusCode(400);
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

    /** Une carte révisée, publiée comme le fait le module review : gamification la compte, puis la quête se relit. */
    private void review(UserRef user) {
        QuarkusTransaction.requiringNew()
                .run(() -> cardReviewed.fire(new CardReviewed(
                        user,
                        UUID.randomUUID(),
                        UUID.randomUUID(),
                        "java",
                        CardType.MULTIPLE_CHOICE,
                        true,
                        true,
                        clock.instant())));
    }

    /** Une notion validée dans le Tour à cet instant. */
    private void lesson(UserRef user, Instant at) {
        fixtures.execute(
                "insert into tour_progress (user_id, notion_id, validated_at) values (:id, gen_random_uuid(), :at)",
                Map.of("id", user.id(), "at", at));
    }

    private void validated(UserRef user) {
        QuarkusTransaction.requiringNew()
                .run(() ->
                        notionValidated.fire(new TourNotionValidated(user, "go", "hello-world", 1, clock.instant())));
    }

    /** L'XP des quêtes de ce compte : il n'en a pas d'autre que la quête à deux tant qu'il ne révise pas. */
    private long questXp(UserRef user) {
        return fixtures.count(
                "select coalesce(sum(amount), 0) from points_ledger where user_id = :id and reason = 'QUEST'",
                Map.of("id", user.id()));
    }

    /** L'XP de la quête à deux de la semaine : son montant ne ressemble à celui d'aucune quête du jour. */
    private long duoQuestXp(UserRef user) {
        return fixtures.count(
                "select coalesce(sum(amount), 0) from points_ledger where user_id = :id and reason = 'QUEST'"
                        + " and amount = :xp",
                Map.of("id", user.id(), "xp", DuoQuestKind.REVIEWS.xp()));
    }

    private static String acceptance(UUID questId) {
        return QUESTS + "/" + questId + "/acceptance";
    }

    private static ValidatableResponse propose(UUID friendshipId, String kind) {
        return given().contentType(ContentType.JSON)
                .body(Map.of("friendshipId", friendshipId.toString(), "kind", kind))
                .post(QUESTS)
                .then();
    }
}
