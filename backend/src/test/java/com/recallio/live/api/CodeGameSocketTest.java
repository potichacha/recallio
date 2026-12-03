package com.recallio.live.api;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;

import com.recallio.content.application.ContentImportService;
import com.recallio.live.application.CodeGameService;
import com.recallio.live.application.LiveGameService;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.JoinAttempts;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.PlayerColor;
import com.recallio.platform.domain.PersonalData;
import com.recallio.user.UserRef;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.test.security.TestSecurity;
import io.quarkus.test.security.oidc.Claim;
import io.quarkus.test.security.oidc.OidcSecurity;
import io.quarkus.websockets.next.BasicWebSocketConnector;
import io.quarkus.websockets.next.WebSocketClientConnection;
import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import io.restassured.response.ValidatableResponse;
import io.restassured.specification.RequestSpecification;
import jakarta.inject.Inject;
import jakarta.persistence.EntityManager;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Les parties à code (ADR 0080), sur l'application démarrée : les routes REST, et de vraies connexions WebSocket. Le
 * compte du test est Alice ; les autres joueurs passent par les services, comme autant de comptes distincts. Les sujets
 * « quiz » (quatre QCM) et « go » (trois QCM) sont publiés ; Java, sans QCM, ne donne aucune question.
 *
 * <p>Ce qui dépend d'une longue attente (une salle d'attente qui ferme au bout d'une demi-heure, la fin de la fenêtre des
 * essais ratés) est vérifié par {@code CodeGameServiceTest}, avec une horloge pilotée.
 */
@QuarkusTest
class CodeGameSocketTest {

    private static final long TIMEOUT_SECONDS = 10;

    private static final String CODE_GAMES = "/api/v1/code-games";
    private static final String LOOKUPS = CODE_GAMES + "/lookups";
    private static final String JOINS = CODE_GAMES + "/joins";
    private static final String LIVE_GAMES = "/api/v1/live-games/";

    private static final String UNKNOWN_CODE = "live.game-code-unknown";

    /** Le nombre de questions demandé par les tests : le minimum, pour des parties courtes. */
    private static final int QUESTIONS = CodeGameSettings.MIN_QUESTIONS;

    /** Les bonnes réponses des QCM du document « quiz », par énoncé ; celles de « go » sont toujours le deuxième choix. */
    private static final Map<String, String> QUIZ_ANSWERS = Map.of(
            "Combien font 2 + 2 ?", "[1]",
            "Quelle est la couleur du ciel par beau temps ?", "[0]",
            "Quels nombres sont pairs ?", "[0, 2]",
            "Combien de jours compte une semaine ?", "[1]");

    @TestHTTPResource("/")
    URI baseUri;

    @Inject
    ContentImportService contentImport;

    @Inject
    CodeGameService codeGames;

    @Inject
    LiveGameService liveGames;

    @Inject
    EntityManager entityManager;

    @BeforeEach
    void importSubjects() throws IOException {
        for (String resource :
                List.of("/content/reference-sample.md", "/content/quiz-sample.md", "/content/go-sample.md")) {
            try (InputStream input = Objects.requireNonNull(getClass().getResourceAsStream(resource))) {
                contentImport.importContent(new String(input.readAllBytes(), StandardCharsets.UTF_8));
            }
        }
    }

    @Test
    void shouldRequireAuthenticationOnEveryRoute() {
        String gameId = LIVE_GAMES + UUID.randomUUID();
        json("{\"settings\": {\"subjects\": [\"quiz\"]}}")
                .post(CODE_GAMES)
                .then()
                .statusCode(401);
        // Chercher un code et rejoindre sa partie se font aussi sans compte (ADR 0082) : voir GuestPlaySocketTest.
        given().get(gameId).then().statusCode(401);
        json("{\"question\": 0, \"selectedChoices\": [0]}")
                .post(gameId + "/answers")
                .then()
                .statusCode(401);
        given().post(gameId + "/start").then().statusCode(401);
        json("{\"subjects\": [\"quiz\"]}").put(gameId + "/settings").then().statusCode(401);
        given().post(gameId + "/reveal").then().statusCode(401);
        given().post(gameId + "/rematch").then().statusCode(401);
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-settings"), @Claim(key = "name", value = "Alice")})
    void shouldOpenAGameWithDefaultSettingsAndValidateTheOthers() {
        open("{\"settings\": {\"subjects\": [\"quiz\", \"go\"]}}")
                .statusCode(201)
                .header("Location", matchesPattern(".*/api/v1/live-games/[0-9a-f-]{36}$"))
                .body("status", equalTo("LOBBY"))
                .body("code", matchesPattern("\\d{6}"))
                .body("groupId", nullValue())
                .body("subject", equalTo("quiz"))
                .body("subjects", contains("quiz", "go"))
                .body("settings.questionCount", equalTo(CodeGameSettings.DEFAULT_QUESTIONS))
                .body("settings.questionSeconds", equalTo(CodeGameSettings.DEFAULT_QUESTION_SECONDS))
                .body("settings.hostPlays", equalTo(true))
                .body("players", empty())
                .body("rematchGameId", nullValue());

        for (String invalid : List.of(
                "{\"settings\": {\"subjects\": []}}",
                "{\"settings\": {\"subjects\": [\"a\", \"b\", \"c\", \"d\", \"e\", \"f\"]}}",
                "{\"settings\": {\"subjects\": [\"quiz\"], \"questionCount\": 4}}",
                "{\"settings\": {\"subjects\": [\"quiz\"], \"questionCount\": 21}}",
                "{\"settings\": {\"subjects\": [\"quiz\"], \"questionSeconds\": 9}}",
                "{\"settings\": {\"subjects\": [\"quiz\"], \"questionSeconds\": 61}}",
                "{\"settings\": {\"subjects\": [\"quiz\"]}, \"displayName\": \"%s\"}".formatted("x".repeat(31)),
                "{}")) {
            open(invalid).statusCode(400);
        }
        open("{\"settings\": {\"subjects\": [\"quiz\", \"inconnu\"]}}")
                .statusCode(422)
                .body("code", equalTo("live.subject-not-available"));
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-hosted"), @Claim(key = "name", value = "Alice")})
    void shouldLimitTheGamesAnAccountHostsAtTheSameTime() {
        for (int game = 0; game < 3; game++) {
            open("{\"settings\": {\"subjects\": [\"quiz\"]}}").statusCode(201);
        }

        open("{\"settings\": {\"subjects\": [\"quiz\"]}}")
                .statusCode(409)
                .body("code", equalTo("live.too-many-hosted-games"));
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-unknown"), @Claim(key = "name", value = "Alice")})
    void shouldAnswerTheSameToAnUnknownAMalformedAStartedAndAClosedCode() {
        // Une partie commencée, et une salle que son dernier joueur a quittée.
        UserRef host = user();
        var started = codeGames.open(host, settings(true, "quiz"), "Hôte", PlayerColor.DEFAULT);
        liveGames.join(host, started.id());
        liveGames.start(host, started.id());
        var closed = codeGames.open(host, settings(true, "quiz"), "Hôte", PlayerColor.DEFAULT);
        liveGames.join(host, closed.id());
        liveGames.leave(host.id(), closed.id());

        List<String> bodies = new ArrayList<>();
        for (String code : List.of("000000", "12ab", codeOf(started), codeOf(closed))) {
            for (String route : List.of(LOOKUPS, JOINS)) {
                bodies.add(json("{\"code\": \"%s\", \"displayName\": \"Alice\"}".formatted(code))
                        .post(route)
                        .then()
                        .statusCode(404)
                        .body("code", equalTo(UNKNOWN_CODE))
                        .extract()
                        .jsonPath()
                        .getString("detail"));
            }
        }

        assertThat(new HashSet<>(bodies))
                .as("le même message dans tous les cas")
                .hasSize(1);
        // Le code n'a rien ouvert : la partie commencée reste invisible à qui ne l'avait pas rejointe.
        given().get(LIVE_GAMES + started.id()).then().statusCode(404).body("code", equalTo("live.game-not-found"));
        liveGames.leave(host.id(), started.id());
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-attempts"), @Claim(key = "name", value = "Alice")})
    void shouldBlockTheAccountAfterTooManyWrongCodes() {
        UserRef host = user();
        String code = codeOf(codeGames.open(host, settings(true, "quiz"), "Hôte", PlayerColor.DEFAULT));
        for (int failure = 0; failure < JoinAttempts.MAX_FAILURES; failure++) {
            json("{\"code\": \"000000\"}")
                    .post(failure % 2 == 0 ? LOOKUPS : JOINS)
                    .then()
                    .statusCode(404);
        }

        // Même le bon code est refusé : sinon la limite n'arrêterait rien.
        json("{\"code\": \"%s\"}".formatted(code))
                .post(LOOKUPS)
                .then()
                .statusCode(429)
                .body("code", equalTo("live.too-many-code-attempts"));
        json("{\"code\": \"%s\", \"displayName\": \"Alice\"}".formatted(code))
                .post(JOINS)
                .then()
                .statusCode(429)
                .body("code", equalTo("live.too-many-code-attempts"));
        // La limite est par compte : un autre trouve la partie.
        assertThat(codeGames.lookup(user(), code).hostName()).isEqualTo("Hôte");
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-full"), @Claim(key = "name", value = "Alice")})
    void shouldRefuseOnePlayerTooMany() {
        UserRef host = user();
        String code = codeOf(codeGames.open(host, settings(true, "quiz"), "Hôte", PlayerColor.DEFAULT));
        for (int player = 1; player < LiveGame.MAX_PLAYERS; player++) {
            codeGames.join(user(), code, "Joueur " + player, PlayerColor.BLUE);
        }

        json("{\"code\": \"%s\", \"displayName\": \"Alice\"}".formatted(code))
                .post(JOINS)
                .then()
                .statusCode(409)
                .body("code", equalTo("live.game-full"));
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-joiner"), @Claim(key = "name", value = "Alice")})
    void shouldJoinByCodeThenFollowTheLobbyAndLeaveItsSettingsToTheHost() throws InterruptedException {
        UserRef host = user();
        var game = codeGames.open(host, settings(true, "quiz", "go"), "Lina", PlayerColor.NIGHT);
        String code = codeOf(game);
        String gameUrl = LIVE_GAMES + game.id();
        liveGames.join(host, game.id());

        // Sans le code, la partie n'existe pas pour Alice, en REST comme sur le WebSocket.
        given().get(gameUrl).then().statusCode(404).body("code", equalTo("live.game-not-found"));
        assertThat(closeCodeOf(game.id())).isEqualTo(LiveGameSocket.CLOSE_NOT_FOUND);

        // Le code s'écrit comme sur l'écran de l'hôte : « 483 921 ».
        String spaced = code.substring(0, 3) + " " + code.substring(3);
        json("{\"code\": \"%s\"}".formatted(spaced))
                .post(LOOKUPS)
                .then()
                .statusCode(200)
                .body("hostName", equalTo("Lina"))
                .body("subjects", contains("quiz", "go"))
                .body("playerCount", equalTo(1));
        given().get(gameUrl).then().statusCode(404);

        json("{\"code\": \"%s\", \"displayName\": \"  Sam  \", \"color\": \"ORANGE\"}".formatted(spaced))
                .post(JOINS)
                .then()
                .statusCode(200)
                .body("id", equalTo(game.id().toString()))
                .body("code", equalTo(code));
        Client alice = connect(game.id());
        JsonPath lobby = alice.nextMessage();
        assertThat(lobby.getString("type")).isEqualTo("game");
        assertThat(lobby.getList("game.players.displayName")).containsExactly("Lina", "Sam");
        assertThat(lobby.getList("game.players.color")).containsExactly("NIGHT", "ORANGE");
        assertThat(lobby.getList("game.players.host")).containsExactly(true, false);

        // Les réglages et le départ sont à l'hôte.
        json("{\"subjects\": [\"go\"], \"questionCount\": 20}")
                .put(gameUrl + "/settings")
                .then()
                .statusCode(403)
                .body("code", equalTo("live.host-only"));
        given().post(gameUrl + "/start").then().statusCode(403).body("code", equalTo("live.host-only"));
        given().post(gameUrl + "/reveal").then().statusCode(403).body("code", equalTo("live.host-only"));
        given().post(gameUrl + "/rematch").then().statusCode(403).body("code", equalTo("live.host-only"));

        // L'hôte les change : Alice le voit aussitôt.
        codeGames.updateSettings(host, game.id(), new CodeGameSettings(List.of("go"), 15, 30, true));
        JsonPath changed = alice.nextMessage();
        assertThat(changed.getList("game.subjects")).containsExactly("go");
        assertThat(changed.getInt("game.settings.questionCount")).isEqualTo(15);
        assertThat(changed.getInt("game.settings.questionSeconds")).isEqualTo(30);

        // Rejoindre de nouveau change son pseudo, sans prendre une seconde place.
        json("{\"code\": \"%s\", \"displayName\": \"Samuel\"}".formatted(code))
                .post(JOINS)
                .then()
                .statusCode(200);
        assertThat(alice.nextMessage().getList("game.players.displayName")).containsExactly("Lina", "Samuel");

        // L'hôte parti de la salle d'attente, le rôle passe à Alice, qui peut alors régler la partie.
        liveGames.leave(host.id(), game.id());
        assertThat(alice.nextMessage().getList("game.players.host")).containsExactly(true);
        json("{\"subjects\": [\"quiz\"], \"questionSeconds\": 10}")
                .put(gameUrl + "/settings")
                .then()
                .statusCode(200)
                .body("subjects", contains("quiz"))
                .body("settings.questionCount", equalTo(CodeGameSettings.DEFAULT_QUESTIONS))
                .body("settings.questionSeconds", equalTo(10));
        json("{\"subjects\": [\"quiz\"], \"questionSeconds\": 5}")
                .put(gameUrl + "/settings")
                .then()
                .statusCode(400);

        alice.connection().closeAndAwait();
        awaitClosed(game.id());
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-group"), @Claim(key = "name", value = "Alice")})
    void shouldKeepTheSettingsOfAGroupGameToItsGroup() {
        String groupId = json("{\"name\": \"Live\"}")
                .post("/api/v1/groups")
                .then()
                .extract()
                .path("id");
        json("""
                {"subjects": ["quiz"], "themes": [], "cardTypes": [], "dailyGoal": 10,
                 "leaderboardVisibility": "NAMED"}
                """).put("/api/v1/groups/" + groupId + "/settings").then().statusCode(200);
        String gameId = json("{\"subject\": \"quiz\"}")
                .post("/api/v1/groups/" + groupId + "/live-games")
                .then()
                .statusCode(201)
                .body("code", nullValue())
                .body("settings", nullValue())
                .body("groupId", equalTo(groupId))
                .body("subjects", contains("quiz"))
                .extract()
                .path("id");

        json("{\"subjects\": [\"go\"]}")
                .put(LIVE_GAMES + gameId + "/settings")
                .then()
                .statusCode(422)
                .body("code", equalTo("live.not-a-code-game"));
        given().post(LIVE_GAMES + gameId + "/rematch")
                .then()
                .statusCode(422)
                .body("code", equalTo("live.not-a-code-game"));
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(
            claims = {@Claim(key = "sub", value = "code-full-game"), @Claim(key = "name", value = "Alice Martin")})
    void shouldPlayAGameOfThreeOnTwoSubjectsUpToTheStandingsThenKeepExportAndEraseIt() throws InterruptedException {
        UUID aliceId = UUID.fromString(
                given().get("/api/v1/me").then().statusCode(200).extract().path("id"));
        JsonPath opened =
                open("""
                        {"settings": {"subjects": ["quiz", "go"], "questionCount": %d, "questionSeconds": 10},
                         "displayName": "Sam", "color": "RED"}
                        """.formatted(QUESTIONS)).statusCode(201).extract().jsonPath();
        UUID gameId = UUID.fromString(opened.getString("id"));
        String code = opened.getString("code");
        String gameUrl = LIVE_GAMES + gameId;
        UserRef ines = user();
        UserRef lina = user();
        codeGames.join(ines, code, "Inès", PlayerColor.GREEN);
        codeGames.join(lina, code, "Lina", PlayerColor.BLUE);

        Client alice = connect(gameId);
        // L'ouverture est asynchrone : on attend qu'Alice soit dans la salle avant d'y faire entrer les autres.
        assertThat(alice.nextMessage().getList("game.players.color")).containsExactly("RED");
        liveGames.join(ines, gameId);
        liveGames.join(lina, gameId);
        assertThat(alice.awaitPlayers(3).getList("game.players.displayName")).containsExactly("Sam", "Inès", "Lina");

        given().post(gameUrl + "/start")
                .then()
                .statusCode(200)
                .body("status", equalTo("QUESTION"))
                .body("code", nullValue())
                .body("round.total", equalTo(QUESTIONS));
        // Une partie commencée ne se rejoint plus par son code.
        json("{\"code\": \"%s\"}".formatted(code)).post(LOOKUPS).then().statusCode(404);

        Set<String> subjects = new HashSet<>();
        for (int question = 0; question < QUESTIONS; question++) {
            JsonPath asked = alice.awaitRound("QUESTION", question);
            assertThat(asked.getMap("game.round.reveal"))
                    .as("la correction attend")
                    .isNull();
            assertThat(asked.getLong("game.round.remainingMs")).isBetween(1L, 10_000L);
            String subject = asked.getString("game.round.subject");
            subjects.add(subject);
            assertThat(asked.getString("game.round.topic")).isNotBlank();
            String right = rightAnswer(subject, asked.getString("game.round.prompt"));

            // Alice et Inès répondent juste, Lina faux : tous ont répondu, la correction n'attend pas le chrono.
            answer(gameUrl, question, right);
            liveGames.answer(ines, gameId, question, selection(right));
            liveGames.answer(lina, gameId, question, Set.of(7));

            JsonPath revealed = alice.awaitRound("REVEAL", question);
            assertThat(revealed.getInt("game.round.reveal.correctCount")).isEqualTo(2);
            List<Integer> choiceCounts = revealed.getList("game.round.reveal.choiceCounts");
            assertThat(choiceCounts)
                    .hasSize(revealed.getList("game.round.choices").size());
            assertThat(choiceCounts.stream().mapToInt(Integer::intValue).sum())
                    .as("Lina a coché un choix qui n'existe pas : seules les deux bonnes réponses se comptent")
                    .isEqualTo(2 * selection(right).size());
            assertThat(revealed.getList("game.standings.displayName"))
                    .hasSize(3)
                    .last()
                    .isEqualTo("Lina");
            // Après la réponse : les points gagnés, dont ceux de la rapidité, et le temps mis.
            String sam = "game.standings.find { it.displayName == 'Sam' }.";
            assertThat(revealed.getInt(sam + "lastPoints")).isBetween(500, 1_000);
            assertThat(revealed.getInt(sam + "lastSpeedPoints")).isEqualTo(revealed.getInt(sam + "lastPoints") - 500);
            assertThat(revealed.getLong(sam + "lastAnswerMs")).isBetween(0L, 10_000L);
            assertThat(revealed.getString(sam + "color")).isEqualTo("RED");
            if (question == 0) {
                assertThat((Object) revealed.get(sam + "previousRank")).isNull();
            } else {
                assertThat(revealed.getInt(sam + "previousRank")).isBetween(1, 2);
            }
        }
        assertThat(subjects).as("les deux sujets sont mêlés").containsExactlyInAnyOrder("quiz", "go");

        JsonPath finished = alice.awaitStatus("FINISHED");
        // Sam et Inès ont tout juste, à quelques millisecondes près : leur ordre n'est pas écrit d'avance.
        assertThat(finished.getInt("game.standings[0].rank")).isEqualTo(1);
        assertThat(finished.getString("game.standings[2].displayName")).isEqualTo("Lina");
        assertThat(finished.getInt("game.standings[2].rank")).isEqualTo(3);
        assertThat(finished.getList("game.standings.correctCount")).containsExactlyInAnyOrder(QUESTIONS, QUESTIONS, 0);
        assertThat(finished.getList("game.standings.averageAnswerMs")).doesNotContainNull();
        assertThat(finished.getList("game.subjects")).containsExactly("quiz", "go");

        // Le résultat est conservé, sans groupe, avec tous ses sujets ; l'export d'Alice le contient.
        await().atMost(Duration.ofSeconds(TIMEOUT_SECONDS))
                .until(() -> count("select count(*) from live_game_player where game_id = :id", gameId) == 3);
        assertThat(count("select count(*) from live_game where id = :id and group_id is null", gameId))
                .isOne();
        assertThat(text("select array_to_string(subject_slugs, ',') from live_game where id = :id", gameId))
                .isEqualTo("quiz,go");
        given().get("/api/v1/me/account/export")
                .then()
                .statusCode(200)
                .body("sections.live.live_game_player", hasSize(1))
                .body("sections.live.live_game_player[0].display_name", equalTo("Sam"))
                .body("sections.live.live_game_player[0].game_id", equalTo(gameId.toString()));

        // Rejouer avec les mêmes joueurs : chacun l'apprend par la partie finie, et y a déjà sa place.
        given().post(LIVE_GAMES + UUID.randomUUID() + "/rematch").then().statusCode(404);
        JsonPath next = given().post(gameUrl + "/rematch")
                .then()
                .statusCode(201)
                .body("status", equalTo("LOBBY"))
                .body("code", notNullValue())
                .body("settings.questionCount", equalTo(QUESTIONS))
                .extract()
                .jsonPath();
        UUID nextId = UUID.fromString(next.getString("id"));
        assertThat(nextId).isNotEqualTo(gameId);
        assertThat(alice.nextMessage().getString("game.rematchGameId")).isEqualTo(nextId.toString());
        assertThat(liveGames.join(ines, nextId).players())
                .singleElement()
                .satisfies(player -> assertThat(player.displayName()).isEqualTo("Inès"));
        given().post(gameUrl + "/rematch").then().statusCode(201).body("id", equalTo(nextId.toString()));
        liveGames.leave(ines.id(), nextId);

        // Le compte supprimé, le résultat reste pour les autres joueurs, sans son pseudo.
        alice.connection().closeAndAwait();
        given().delete("/api/v1/me/account").then().statusCode(204);
        assertThat(QuarkusTransaction.requiringNew()
                        .call(() -> entityManager
                                .createNativeQuery("select display_name from live_game_player where user_id = :id")
                                .setParameter("id", aliceId)
                                .getResultList()))
                .containsExactly(PersonalData.DELETED_ACCOUNT_NAME);
        liveGames.leave(ines.id(), gameId);
        liveGames.leave(lina.id(), gameId);
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-reconnect"), @Claim(key = "name", value = "Alice")})
    void shouldLetAPlayerComeBackToAStartedGameWithoutTheCode() throws InterruptedException {
        UserRef host = user();
        var game = codeGames.open(host, settings(true, "quiz", "go"), "Lina", PlayerColor.DEFAULT);
        json("{\"code\": \"%s\", \"displayName\": \"Sam\"}".formatted(codeOf(game)))
                .post(JOINS)
                .then()
                .statusCode(200);
        liveGames.join(host, game.id());
        Client first = connect(game.id());
        first.awaitPlayers(2);
        liveGames.start(host, game.id());
        String prompt = first.awaitRound("QUESTION", 0).getString("game.round.prompt");

        // La connexion tombe en pleine question : la partie continue sans elle.
        first.connection().closeAndAwait();
        await().atMost(Duration.ofSeconds(TIMEOUT_SECONDS))
                .until(() -> liveGames.game(host, game.id()).players().size() == 1);

        // Elle revient par l'identifiant de la partie, et retrouve la question en cours, sans sa correction.
        Client back = connect(game.id());
        JsonPath resumed = back.nextMessage();
        assertThat(resumed.getString("game.status")).isEqualTo("QUESTION");
        assertThat(resumed.getInt("game.round.index")).isZero();
        assertThat(resumed.getString("game.round.prompt")).isEqualTo(prompt);
        assertThat(resumed.getMap("game.round.reveal")).isNull();
        assertThat(resumed.getList("game.players.displayName")).containsExactly("Lina", "Sam");
        answer(LIVE_GAMES + game.id(), 0, "[0]");

        // L'hôte parti en cours de partie, elle va à son terme : le chrono ne dépend de personne.
        liveGames.leave(host.id(), game.id());
        assertThat(back.awaitRound("REVEAL", 0).getList("game.players.displayName"))
                .containsExactly("Sam");
        assertThat(back.awaitRound("QUESTION", 1).getString("game.hostId"))
                .isEqualTo(host.id().toString());
        back.connection().closeAndAwait();
        awaitClosed(game.id());
    }

    @Test
    @TestSecurity(user = "alice")
    @OidcSecurity(claims = {@Claim(key = "sub", value = "code-presenter"), @Claim(key = "name", value = "Alice")})
    void shouldLetTheHostPresentWithoutPlayingAndSkipToTheReveal() throws InterruptedException {
        JsonPath opened = open("""
                        {"settings": {"subjects": ["quiz", "go"], "questionCount": 5, "questionSeconds": 60,
                                      "hostPlays": false}}
                        """)
                .statusCode(201)
                .body("settings.hostPlays", equalTo(false))
                .extract()
                .jsonPath();
        UUID gameId = UUID.fromString(opened.getString("id"));
        String gameUrl = LIVE_GAMES + gameId;
        Client screen = connect(gameId);
        assertThat(screen.nextMessage().getList("game.players"))
                .as("l'hôte présente : il n'est pas un joueur")
                .isEmpty();

        // Personne à faire jouer.
        given().post(gameUrl + "/start").then().statusCode(409).body("code", equalTo("live.no-players"));

        UserRef ines = user();
        UserRef lina = user();
        codeGames.join(ines, opened.getString("code"), "Inès", PlayerColor.GREEN);
        codeGames.join(lina, opened.getString("code"), "Lina", PlayerColor.BLUE);
        liveGames.join(ines, gameId);
        liveGames.join(lina, gameId);
        screen.awaitPlayers(2);
        given().post(gameUrl + "/reveal").then().statusCode(409).body("code", equalTo("live.round-closed"));
        given().post(gameUrl + "/start").then().statusCode(200);
        screen.awaitRound("QUESTION", 0);

        // L'écran de l'hôte ne répond pas.
        json("{\"question\": 0, \"selectedChoices\": [0]}")
                .post(gameUrl + "/answers")
                .then()
                .statusCode(409)
                .body("code", equalTo("live.not-in-game"));

        // Inès a répondu, Lina tarde : l'hôte passe à la réponse sans attendre la minute du chrono.
        liveGames.answer(ines, gameId, 0, Set.of(0));
        JsonPath waiting = screen.nextMessage();
        assertThat(waiting.getString("game.status")).isEqualTo("QUESTION");
        assertThat(waiting.getInt("game.round.answeredCount")).isEqualTo(1);
        assertThat(waiting.getList("game.players.answered")).containsExactly(true, false);
        given().post(gameUrl + "/reveal").then().statusCode(200).body("status", equalTo("REVEAL"));

        JsonPath revealed = screen.awaitRound("REVEAL", 0);
        List<Integer> choiceCounts = revealed.getList("game.round.reveal.choiceCounts");
        assertThat(choiceCounts.getFirst()).as("la répartition des réponses").isEqualTo(1);
        assertThat(revealed.getList("game.standings.displayName"))
                .as("l'hôte qui présente n'est pas au classement")
                .containsExactlyInAnyOrder("Inès", "Lina");

        liveGames.leave(ines.id(), gameId);
        liveGames.leave(lina.id(), gameId);
        screen.connection().closeAndAwait();
        awaitClosed(gameId);
    }

    private static String rightAnswer(String subject, String prompt) {
        return "go".equals(subject) ? "[1]" : Objects.requireNonNull(QUIZ_ANSWERS.get(prompt), "QCM inattendu");
    }

    private static Set<Integer> selection(String json) {
        return Set.copyOf(JsonPath.from("{\"selected\": %s}".formatted(json)).getList("selected", Integer.class));
    }

    private static void answer(String gameUrl, int question, String selectedChoices) {
        json("{\"question\": %d, \"selectedChoices\": %s}".formatted(question, selectedChoices))
                .post(gameUrl + "/answers")
                .then()
                .statusCode(200);
    }

    private static RequestSpecification json(String body) {
        return given().contentType(ContentType.JSON).body(body);
    }

    private static ValidatableResponse open(String body) {
        return json(body).post(CODE_GAMES).then();
    }

    private static CodeGameSettings settings(boolean hostPlays, String... subjects) {
        return new CodeGameSettings(List.of(subjects), QUESTIONS, 10, hostPlays);
    }

    private static UserRef user() {
        return new UserRef(UUID.randomUUID(), ZoneOffset.UTC);
    }

    /** Le code d'une partie, lu sur sa salle d'attente : une fois commencée, elle ne le donne plus. */
    private static String codeOf(Snapshot lobby) {
        return Objects.requireNonNull(lobby.code(), "partie sans code").value();
    }

    private Client connect(UUID gameId) {
        BlockingQueue<String> messages = new LinkedBlockingQueue<>();
        WebSocketClientConnection connection = BasicWebSocketConnector.create()
                .baseUri(baseUri)
                .path("/api/v1/live/" + gameId)
                .onTextMessage((client, message) -> messages.add(message))
                .connectAndAwait();
        return new Client(connection, messages);
    }

    /** Le code de fermeture d'une connexion que le serveur refuse. */
    private int closeCodeOf(UUID gameId) throws InterruptedException {
        BlockingQueue<Integer> closeCodes = new LinkedBlockingQueue<>();
        BasicWebSocketConnector.create()
                .baseUri(baseUri)
                .path("/api/v1/live/" + gameId)
                .onClose((connection, reason) -> closeCodes.add(reason.getCode()))
                .connectAndAwait();
        return Objects.requireNonNull(closeCodes.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS), "connexion restée ouverte");
    }

    /** La fermeture se propage de façon asynchrone : on attend que la partie disparaisse. */
    private static void awaitClosed(UUID gameId) {
        await().atMost(Duration.ofSeconds(TIMEOUT_SECONDS))
                .until(() -> given().get(LIVE_GAMES + gameId).statusCode() == 404);
    }

    private long count(String sql, UUID id) {
        return QuarkusTransaction.requiringNew()
                .call(() -> ((Number) entityManager
                                .createNativeQuery(sql)
                                .setParameter("id", id)
                                .getSingleResult())
                        .longValue());
    }

    private String text(String sql, UUID id) {
        return QuarkusTransaction.requiringNew().call(() -> (String)
                entityManager.createNativeQuery(sql).setParameter("id", id).getSingleResult());
    }

    private record Client(WebSocketClientConnection connection, BlockingQueue<String> messages) {

        JsonPath nextMessage() throws InterruptedException {
            String message = messages.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS);
            assertThat(message).as("message du serveur").isNotNull();
            return JsonPath.from(Objects.requireNonNull(message));
        }

        /** Le prochain message où la partie a ce statut ; ceux d'avant (arrivées, réponses) sont passés. */
        JsonPath awaitStatus(String status) throws InterruptedException {
            while (true) {
                JsonPath message = nextMessage();
                if (status.equals(message.getString("game.status"))) {
                    return message;
                }
            }
        }

        /** Le prochain message où cette question en est à cette étape. */
        JsonPath awaitRound(String status, int index) throws InterruptedException {
            while (true) {
                JsonPath message = awaitStatus(status);
                if (message.getInt("game.round.index") == index) {
                    return message;
                }
            }
        }

        /** Le prochain message où la salle compte ce nombre de joueurs. */
        JsonPath awaitPlayers(int count) throws InterruptedException {
            while (true) {
                JsonPath message = nextMessage();
                if (message.getList("game.players").size() == count) {
                    return message;
                }
            }
        }
    }
}
