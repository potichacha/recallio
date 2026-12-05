package com.recallio.ranked.api;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.hasKey;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;

import com.recallio.content.CardDirectory.CardSnapshot;
import com.recallio.content.application.ContentImportService;
import com.recallio.content.domain.source.SubjectFolder;
import com.recallio.ranked.application.DuelService;
import com.recallio.ranked.application.DuelService.Turn;
import com.recallio.ranked.application.LadderService;
import com.recallio.ranked.application.LadderService.Ladder;
import com.recallio.ranked.domain.Duel;
import com.recallio.ranked.domain.Duel.Status;
import com.recallio.ranked.domain.League;
import com.recallio.ranked.domain.LeagueChange;
import com.recallio.ranked.domain.LeagueChange.Movement;
import com.recallio.ranked.domain.Rank;
import com.recallio.ranked.domain.Rank.Tier;
import com.recallio.ranked.domain.RankedRepositories.StandingRepository;
import com.recallio.ranked.domain.Season;
import com.recallio.ranked.domain.Standing;
import com.recallio.ranked.domain.glicko.Rating;
import com.recallio.user.UserRef;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.quarkus.test.security.oidc.Claim;
import io.quarkus.test.security.oidc.OidcSecurity;
import io.restassured.http.ContentType;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Le classé à points de ligue (ADR 0083), de bout en bout : le placement qui fixe le rang, les points d'un duel, la
 * promotion, la protection, la rétrogradation, l'échelle d'un sujet et ce qu'elle tait, l'export et la suppression
 * d'un compte, et la migration des comptes déjà classés. Le sujet de test est à lui : son échelle ne contient que ses
 * joueurs.
 */
@QuarkusTest
class LeagueTest {

    private static final String SUBJECT = "zig";
    private static final String ME = "/api/v1/me";
    private static final String LADDER = "/api/v1/ranked/ladders/" + SUBJECT;

    private static final String SUBJECT_HEADER = """
            subject: zig
            title: Zig
            category: languages
            position: 1010
            status: published
            """;

    private static final String REFERENTIAL = """
            domain: bases
            title: Les bases
            position: 10
            chapters:
              - id: tout
                title: Tout
                notions:
                  - {id: tranches, title: "Les tranches", level: beginner, priority: 1}
                  - {id: erreurs, title: "Les erreurs", level: beginner, priority: 1}
            """;

    private static final String SLICES = """
            notion: tranches
            cards:
              - {key: vf1, format: true-false, question: "Une tranche Zig connaît sa longueur.", truth: true, answer: "Oui."}
              - {key: vf2, format: true-false, question: "Une tranche Zig possède sa mémoire.", truth: false, answer: "Non."}
              - {key: vf3, format: true-false, question: "Un tableau Zig a une taille connue à la compilation.", truth: true, answer: "Oui."}
            """;

    private static final String ERRORS = """
            notion: erreurs
            cards:
              - {key: vf1, format: true-false, question: "Zig a des exceptions.", truth: false, answer: "Non, des erreurs en valeur."}
              - {key: vf2, format: true-false, question: "`try` propage une erreur.", truth: true, answer: "Oui."}
              - {key: vf3, format: true-false, question: "`catch` ne rend jamais de valeur.", truth: false, answer: "Il en rend une."}
            """;

    private static final Rank GOLD_1 = new Rank(Tier.GOLD, 1);
    private static final Rank GOLD_2 = new Rank(Tier.GOLD, 2);
    private static final Rank GOLD_3 = new Rank(Tier.GOLD, 3);
    private static final Rank PLATINUM_4 = new Rank(Tier.PLATINUM, 4);
    private static final Rank MASTER = new Rank(Tier.MASTER, 0);

    @Inject
    ContentImportService contentImport;

    @Inject
    DuelService duels;

    @Inject
    LadderService ladders;

    @Inject
    StandingRepository standings;

    @Inject
    EntityManager entityManager;

    @Inject
    Clock clock;

    @BeforeEach
    void importSubjectAndEmptyItsLadder() {
        contentImport.importFolder(new SubjectFolder(
                SUBJECT_HEADER,
                Map.of("01-bases.yaml", REFERENTIAL),
                Map.of("bases/tranches.yaml", SLICES, "bases/erreurs.yaml", ERRORS)));
        execute("delete from ranked_standing where subject_slug = 'zig'", Map.of());
    }

    @Test
    void shouldPlaceThenPromoteProtectAndDemote() {
        UserRef alice = player();

        // Le placement : cinq duels, le rang caché ; le cinquième le fixe, avec ses points, d'après la cote.
        for (int duel = 0; duel < Standing.PLACEMENT_DUELS - 1; duel++) {
            UUID placementDuel = play(alice, player());
            assertThat(standing(alice).orElseThrow().isPlacing()).isTrue();
            assertThat(change(alice, placementDuel).movement()).isEqualTo(Movement.PLACEMENT);
        }
        UUID lastPlacementDuel = play(alice, player());
        Standing placed = standing(alice).orElseThrow();
        assertThat(league(alice)).isEqualTo(League.placed(placed.rating().rating()));
        assertThat(league(alice).shieldDuels()).isZero();
        LeagueChange placement = change(alice, lastPlacementDuel);
        assertThat(placement.movement()).isEqualTo(Movement.PLACED);
        assertThat(placement.before()).isNull();
        assertThat(placement.after()).isNotNull();
        assertThat(Objects.requireNonNull(placement.after()).rank())
                .isEqualTo(league(alice).rank());

        // La promotion : à 100 points, la division du dessus, le surplus reporté, trois duels protégés.
        seed(alice, new Rating(1697, 60, 0.06), new League(GOLD_1, 95, 0), GOLD_1);
        UUID promotionDuel = play(alice, player());
        League promoted = league(alice);
        LeagueChange promotion = change(alice, promotionDuel);
        assertThat(promoted.rank()).isEqualTo(PLATINUM_4);
        assertThat(promoted.shieldDuels()).isEqualTo(League.PROTECTED_DUELS);
        assertThat(promotion.movement()).isEqualTo(Movement.PROMOTION);
        assertThat(promotion.delta()).isBetween(10, 40);
        assertThat(promoted.points()).isEqualTo(95 + promotion.delta() - League.DIVISION_POINTS);
        assertThat(promotion.seasonBest()).isTrue();
        assertThat(standing(alice).orElseThrow().peakRank()).isEqualTo(PLATINUM_4);

        // La protection : trois défaites, les points à zéro, le rang tient.
        seed(alice, new Rating(1700, 60, 0.06), new League(PLATINUM_4, 5, League.PROTECTED_DUELS), PLATINUM_4);
        for (int remaining = League.PROTECTED_DUELS - 1; remaining >= 0; remaining--) {
            UUID lost = play(player(), alice);
            assertThat(league(alice)).isEqualTo(new League(PLATINUM_4, 0, remaining));
            assertThat(change(alice, lost).movement()).isEqualTo(Movement.NONE);
        }

        // La rétrogradation : à zéro point, hors protection, une défaite de plus.
        UUID demotionDuel = play(player(), alice);
        LeagueChange demotion = change(alice, demotionDuel);
        assertThat(league(alice)).isEqualTo(new League(GOLD_1, 75, 0));
        assertThat(demotion.movement()).isEqualTo(Movement.DEMOTION);
        assertThat(demotion.delta()).isEqualTo(-25);
        // Le meilleur rang de la saison reste celui de la promotion.
        assertThat(standing(alice).orElseThrow().peakRank()).isEqualTo(PLATINUM_4);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "league-api"), @Claim(key = "name", value = "Sacha")})
    void shouldShowLeaguePointsOnTheOverviewTheDuelAndTheHistoryButNeverARating() {
        UserRef me = new UserRef(profileId(), ZoneOffset.UTC);
        UUID ines = user("Inès", "ines-league-api");
        seed(me, new Rating(1582, 60, 0.06), new League(GOLD_3, 64, 0), GOLD_3);
        seed(new UserRef(ines, ZoneOffset.UTC), new Rating(1625, 60, 0.06), new League(GOLD_2, 50, 0), GOLD_2);
        given().contentType(ContentType.JSON)
                .body("{\"subjects\": [\"zig\"]}")
                .put("/api/v1/me/followed-subjects")
                .then()
                .statusCode(200);

        UUID duel = play(me, new UserRef(ines, ZoneOffset.UTC));

        // Battre mieux classé que soi rapporte plus que la base.
        int delta = given().get("/api/v1/ranked/duels/" + duel)
                .then()
                .statusCode(200)
                .body("result.outcome", is("WIN"))
                .body("result.placing", is(false))
                .body("result.promoted", is(false))
                .body("result.rankBefore.tier", is("GOLD"))
                .body("result.rankBefore.division", is(3))
                .body("result.rankAfter.division", is(3))
                .body("result.opponentRank.tier", is("GOLD"))
                .body("result.opponentRank.division", is(2))
                .body("opponent.displayName", is("Inès"))
                .body("result.league.movement", is("NONE"))
                .body("result.league.pointsBefore", is(64))
                .body("result.league.nextRank.division", is(2))
                .body("result.league.shieldDuels", is(0))
                .body("result.league.seasonBest", is(false))
                .extract()
                .path("result.league.pointsDelta");
        assertThat(delta).isBetween(21, 35);

        duels.queueLive(player(), SUBJECT);
        String overview = given().get("/api/v1/me/ranked")
                .then()
                .statusCode(200)
                .body("subjects.find { it.subject == 'zig' }.placing", is(false))
                .body("subjects.find { it.subject == 'zig' }.rank.tier", is("GOLD"))
                .body("subjects.find { it.subject == 'zig' }.rank.division", is(3))
                .body("subjects.find { it.subject == 'zig' }.points", is(64 + delta))
                .body("subjects.find { it.subject == 'zig' }.pointsToPromotion", is(36 - delta))
                .body("subjects.find { it.subject == 'zig' }.nextRank.division", is(2))
                .body("subjects.find { it.subject == 'zig' }.shieldDuels", is(0))
                .body("subjects.find { it.subject == 'zig' }.peakRank.division", is(3))
                .body("subjects.find { it.subject == 'zig' }.liveWaiting", is(1))
                .extract()
                .asString();
        assertThat(overview).doesNotContain("rating", "deviation");

        given().get("/api/v1/me/ranked/duels?subject=zig")
                .then()
                .statusCode(200)
                .body("$", hasSize(1))
                .body("[0].outcome", is("WIN"))
                .body("[0].opponentName", is("Inès"))
                .body("[0].opponentRank.division", is(2))
                .body("[0].myCorrect", is(Duel.QUESTIONS))
                .body("[0].opponentCorrect", is(0))
                .body("[0].pointsDelta", is(delta))
                .body("[0].movement", is("NONE"));
        given().get("/api/v1/me/ranked/duels?subject=aucun")
                .then()
                .statusCode(200)
                .body("$", empty());

        // L'adversaire, lui, a perdu des points : sa variation est gardée avec le même duel.
        LeagueChange theirs = change(new UserRef(ines, ZoneOffset.UTC), duel);
        assertThat(theirs.delta()).isBetween(-30, -10);
        assertThat(Objects.requireNonNull(theirs.before()).points()).isEqualTo(50);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "league-ladder"), @Claim(key = "name", value = "Sacha")})
    void shouldNameOnlyPublicProfilesOnTheLadderAndAlwaysShowMyPlace() {
        UUID me = profileId();
        Instant now = clock.instant();
        UUID ines = user("Inès", "ines-ladder");
        UUID noe = user("Noé", "noe-ladder");
        UUID privateFirst = user("Camille Privée", null);
        UUID privateSecond = user("Dominique Privé", null);
        rank(ines, new League(MASTER, 412, 0), now);
        rank(noe, new League(MASTER, 377, 0), now);
        // À égalité de rang et de points, le premier arrivé à ce total est devant.
        rank(privateSecond, new League(GOLD_1, 80, 0), now);
        rank(privateFirst, new League(GOLD_1, 80, 0), now.minus(Duration.ofHours(1)));
        rank(me, new League(GOLD_3, 64, 0), now);
        // Ni un joueur en placement, ni un joueur resté à la saison d'avant ne sont sur l'échelle.
        Season season = Season.of(now);
        save(
                new Standing(
                        user("Placement", "placing-ladder"),
                        SUBJECT,
                        season,
                        Rating.START,
                        3,
                        3,
                        0,
                        0,
                        null,
                        null,
                        null),
                now);
        Season last = Season.of(now.minus(Duration.ofDays(100)));
        save(
                new Standing(
                        user("Ancien", "former-ladder"),
                        SUBJECT,
                        last,
                        new Rating(2200, 60, 0.06),
                        9,
                        9,
                        0,
                        0,
                        2200.0,
                        new League(MASTER, 200, 0),
                        MASTER),
                now);

        String firstPage = given().get(LADDER + "?size=3")
                .then()
                .statusCode(200)
                .body("subject", is(SUBJECT))
                .body("title", is("Zig"))
                .body("season", is(season.id()))
                .body("players", is(5))
                .body("page", is(0))
                .body("size", is(3))
                .body("rows.position", contains(1, 2, 3))
                .body("rows.displayName", contains(is("Inès"), is("Noé"), nullValue()))
                .body("rows.handle", contains(is("ines-ladder"), is("noe-ladder"), nullValue()))
                .body("rows.points", contains(412, 377, 80))
                .body("rows[0].rank.tier", is("MASTER"))
                .body("rows[2].rank.tier", is("GOLD"))
                .body("rows[2].rank.division", is(1))
                .body("rows.me", contains(false, false, false))
                // Ma place, même privée, même hors de la première page.
                .body("mine.position", is(5))
                .body("mine.rank.division", is(3))
                .body("mine.points", is(64))
                .body("mine.topPercent", is(100))
                .body("publicProfile", is(false))
                .extract()
                .asString();
        // Une ligne privée n'a rien qui dise de qui elle est : ni nom, ni adresse, ni identifiant.
        assertThat(firstPage)
                .doesNotContain("Camille", "Dominique", privateFirst.toString(), privateSecond.toString(), "rating");
        assertThat(position(privateFirst)).isEqualTo(3);
        assertThat(position(privateSecond)).isEqualTo(4);

        given().get(LADDER + "?size=3&page=1")
                .then()
                .statusCode(200)
                .body("rows.position", contains(4, 5))
                .body("rows.displayName", contains(nullValue(), nullValue()))
                .body("rows.me", contains(false, true))
                .body("rows[1]", hasKey("points"));
        given().get(LADDER + "?size=3&page=7")
                .then()
                .statusCode(200)
                .body("rows", empty())
                .body("mine.position", is(5));

        // Son profil rendu public, son nom et son adresse figurent sur sa ligne.
        execute(
                "insert into public_profile (user_id, handle, visible, updated_at) values (:id, 'sacha-ladder', true, now())",
                Map.of("id", me));
        given().get(LADDER + "?size=50")
                .then()
                .statusCode(200)
                .body("publicProfile", is(true))
                .body("rows[4].displayName", is("Sacha"))
                .body("rows[4].handle", is("sacha-ladder"))
                .body("rows[4].me", is(true));
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "league-ladder-edges"), @Claim(key = "name", value = "Sacha")})
    void shouldBoundTheLadderAndHideMyPlaceWhileIAmPlacing() {
        UUID me = profileId();
        Instant now = clock.instant();
        rank(user("Inès", "ines-ladder-edges"), new League(GOLD_2, 10, 0), now);
        save(new Standing(me, SUBJECT, Season.of(now), Rating.START, 2, 1, 1, 0, null, null, null), now);

        given().get(LADDER)
                .then()
                .statusCode(200)
                .body("players", is(1))
                .body("size", is(20))
                .body("rows", hasSize(1))
                .body("mine", nullValue());
        given().get(LADDER + "?size=51").then().statusCode(400);
        given().get(LADDER + "?page=-1").then().statusCode(400);
        given().get("/api/v1/ranked/ladders/inconnu").then().statusCode(404);
    }

    @Test
    void shouldRequireAnAccountToReadTheLadder() {
        given().get(LADDER).then().statusCode(401);
    }

    @Test
    @TestSecurity(user = "sacha")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "league-account"), @Claim(key = "name", value = "Sacha")})
    void shouldExportLeaguePointsThenLeaveTheLadderWhenTheAccountIsDeleted() {
        UserRef me = new UserRef(profileId(), ZoneOffset.UTC);
        UserRef other = player();
        seed(me, new Rating(1582, 60, 0.06), new League(GOLD_3, 64, 0), GOLD_3);
        seed(other, new Rating(1582, 60, 0.06), new League(GOLD_3, 60, 0), GOLD_3);
        UUID duel = play(me, other);
        League mine = league(me);
        assertThat(ladders.page(other, SUBJECT, 0, 10).players()).isEqualTo(2);

        given().get("/api/v1/me/account/export")
                .then()
                .statusCode(200)
                .body("sections.ranked.ranked_standing[0].league_step", is(GOLD_3.step()))
                .body("sections.ranked.ranked_standing[0].league_points", is(mine.points()))
                .body("sections.ranked.duel_player[0].league_movement", is("NONE"))
                .body("sections.ranked.duel_player[0].league_points_before", is(64))
                .body("sections.ranked.duel_player[0].league_delta", is(mine.points() - 64));

        given().delete("/api/v1/me/account").then().statusCode(204);

        // Sa ligne quitte l'échelle ; le duel reste, avec sa variation : il est aussi celui de son adversaire.
        Ladder ladder = ladders.page(other, SUBJECT, 0, 10);
        assertThat(ladder.players()).isEqualTo(1);
        assertThat(ladder.rows()).hasSize(1);
        assertThat(Objects.requireNonNull(ladder.mine()).position()).isEqualTo(1);
        assertThat(standing(me)).isEmpty();
        assertThat(change(other, duel).movement()).isEqualTo(Movement.NONE);
        assertThat(number(
                        "select league_delta from duel_player where duel_id = :duel and user_id = :user",
                        duel,
                        me.id()))
                .isEqualTo(mine.points() - 64);
    }

    /** Les comptes déjà classés (ADR 0083) : la migration leur donne le rang que leur cote affichait, et ses points. */
    @Test
    void shouldGiveAlreadyRankedAccountsTheRankTheirRatingShowed() throws IOException {
        Map<UUID, double[]> legacy = Map.of(
                UUID.randomUUID(), new double[] {900, 950},
                UUID.randomUUID(), new double[] {1100, 1100},
                UUID.randomUUID(), new double[] {1571.5, 1660},
                UUID.randomUUID(), new double[] {1599.99, 1599.99},
                UUID.randomUUID(), new double[] {1700, 1650},
                UUID.randomUUID(), new double[] {2099.9, 2099.9},
                UUID.randomUUID(), new double[] {2100, 2100},
                UUID.randomUUID(), new double[] {2306.4, 2400});
        UUID placing = UUID.randomUUID();
        legacy.forEach((user, ratings) -> insertLegacy(user, ratings[0], Double.valueOf(ratings[1]), 12));
        insertLegacy(placing, 1650, null, 3);

        List<String> updates = migrationUpdates();
        assertThat(updates).hasSize(2);
        // Deux fois : la migration ne touche que les lignes sans rang.
        for (int run = 0; run < 2; run++) {
            updates.forEach(update -> execute(update, Map.of()));
        }

        legacy.forEach((user, ratings) -> {
            League expected = League.placed(ratings[0]);
            Rank reached = Rank.of(ratings[1]);
            // Lues en base : le domaine saurait redonner son rang à une ligne restée sans.
            assertThat(column("league_step", user))
                    .as("rang d'une cote de %s", ratings[0])
                    .isEqualTo(expected.rank().step());
            assertThat(column("league_points", user))
                    .as("points d'une cote de %s", ratings[0])
                    .isEqualTo(expected.points());
            assertThat(column("league_shield", user)).isZero();
            assertThat(column("peak_step", user))
                    .isEqualTo((reached.isAbove(expected.rank()) ? reached : expected.rank()).step());
            assertThat(standings.find(user, SUBJECT).orElseThrow().league()).isEqualTo(expected);
            assertThat(ladders.page(new UserRef(user, ZoneOffset.UTC), SUBJECT, 0, 1)
                            .mine())
                    .isNotNull();
        });
        assertThat(column("league_step", placing)).isNull();
        assertThat(ladders.page(player(), SUBJECT, 0, 50).players()).isEqualTo(legacy.size());
    }

    private static UserRef player() {
        return new UserRef(UUID.randomUUID(), ZoneOffset.UTC);
    }

    private static UUID profileId() {
        return UUID.fromString(given().get(ME).then().statusCode(200).extract().path("id"));
    }

    /** Un compte, avec un profil public à cette adresse, ou privé sans adresse. */
    private UUID user(String displayName, @Nullable String handle) {
        UUID id = UUID.randomUUID();
        execute("""
                insert into app_user (id, oidc_subject, display_name, timezone, created_at, updated_at)
                values (:id, :subject, :name, 'UTC', now(), now())
                """, Map.of("id", id, "subject", "league-" + id, "name", displayName));
        if (handle != null) {
            execute(
                    "insert into public_profile (user_id, handle, visible, updated_at) values (:id, :handle, true, now())",
                    Map.of("id", id, "handle", handle));
        }
        return id;
    }

    /** Un joueur classé à cette place, arrivé là à cet instant. */
    private void rank(UUID userId, League league, Instant reachedAt) {
        Season season = Season.of(clock.instant());
        save(
                new Standing(
                        userId, SUBJECT, season, new Rating(1600, 60, 0.06), 9, 5, 4, 0, 1600.0, league, league.rank()),
                reachedAt);
    }

    private void seed(UserRef user, Rating rating, League league, Rank peak) {
        Instant now = clock.instant();
        save(new Standing(user.id(), SUBJECT, Season.of(now), rating, 9, 5, 4, 0, rating.rating(), league, peak), now);
    }

    private void save(Standing standing, Instant now) {
        QuarkusTransaction.requiringNew().run(() -> standings.save(standing, now));
    }

    private Optional<Standing> standing(UserRef user) {
        return standings.find(user.id(), SUBJECT);
    }

    /** La place affichée du joueur, placement fini. */
    private League league(UserRef user) {
        return Objects.requireNonNull(standing(user).orElseThrow().league());
    }

    private int position(UUID userId) {
        return standings
                .ladderPosition(userId, SUBJECT, Season.of(clock.instant()))
                .orElseThrow();
    }

    /** Ce que le duel a changé pour ce joueur, tel qu'il est gardé avec le duel. */
    private LeagueChange change(UserRef user, UUID duelId) {
        Duel duel = duels.view(user, duelId);
        assertThat(duel.status()).isEqualTo(Status.FINISHED);
        return Objects.requireNonNull(duel.player(user.id()).orElseThrow().league());
    }

    /** Un duel asynchrone entre ces deux joueurs : le premier répond tout juste, le second tout faux. */
    private UUID play(UserRef winner, UserRef loser) {
        Duel opened = duels.findAsync(winner, SUBJECT);
        assertThat(opened.status()).isEqualTo(Status.OPEN);
        playAll(winner, opened.id(), true);
        assertThat(duels.findAsync(loser, SUBJECT).id()).isEqualTo(opened.id());
        playAll(loser, opened.id(), false);
        return opened.id();
    }

    private void playAll(UserRef user, UUID duelId, boolean right) {
        for (Optional<Turn> turn = duels.next(user, duelId); turn.isPresent(); turn = duels.next(user, duelId)) {
            CardSnapshot card = turn.get().card();
            Set<Integer> wrong = card.correctChoices().contains(0) ? Set.of(1) : Set.of(0);
            duels.answer(user, duelId, turn.get().position(), right ? card.correctChoices() : wrong, null);
            if (turn.get().position() == turn.get().total() - 1) {
                return;
            }
        }
    }

    /** Une place telle que le code d'avant les points de ligue l'écrivait. */
    private void insertLegacy(UUID user, double rating, @Nullable Double peak, int seasonDuels) {
        Map<String, @Nullable Object> parameters = new HashMap<>();
        parameters.put("user", user);
        parameters.put("season", Season.of(clock.instant()).id());
        parameters.put("rating", rating);
        parameters.put("duels", seasonDuels);
        parameters.put("peak", peak);
        execute("""
                insert into ranked_standing (user_id, subject_slug, season, rating, deviation, volatility,
                    season_duels, wins, losses, draws, peak_rating, updated_at)
                values (:user, 'zig', :season, :rating, 80, 0.06, :duels, 0, 0, 0, cast(:peak as double precision), now())
                """, parameters);
    }

    private @Nullable Integer column(String column, UUID user) {
        return QuarkusTransaction.requiringNew().call(() -> {
            Object value = entityManager
                    .createNativeQuery(
                            "select " + column + " from ranked_standing where user_id = :user and subject_slug = 'zig'")
                    .setParameter("user", user)
                    .getSingleResult();
            return value == null ? null : ((Number) value).intValue();
        });
    }

    /** Les {@code UPDATE} de la migration V40, tels qu'elle les exécute. */
    private static List<String> migrationUpdates() throws IOException {
        try (InputStream file = LeagueTest.class.getResourceAsStream("/db/migration/V40__league_points.sql")) {
            assertThat(file).isNotNull();
            String sql = new String(file.readAllBytes(), StandardCharsets.UTF_8).replaceAll("(?m)^\\s*--.*$", "");
            return Arrays.stream(sql.split(";"))
                    .map(String::strip)
                    .filter(statement -> statement.startsWith("UPDATE"))
                    .toList();
        }
    }

    private void execute(String sql, Map<String, ? extends @Nullable Object> parameters) {
        QuarkusTransaction.requiringNew().run(() -> {
            var query = entityManager.createNativeQuery(sql);
            parameters.forEach(query::setParameter);
            query.executeUpdate();
        });
    }

    private int number(String sql, UUID duel, UUID user) {
        return QuarkusTransaction.requiringNew()
                .call(() -> ((Number) entityManager
                                .createNativeQuery(sql)
                                .setParameter("duel", duel)
                                .setParameter("user", user)
                                .getSingleResult())
                        .intValue());
    }
}
