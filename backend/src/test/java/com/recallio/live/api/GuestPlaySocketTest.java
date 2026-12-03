package com.recallio.live.api;

import static io.restassured.RestAssured.given;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;
import static org.hamcrest.Matchers.equalTo;
import static org.hamcrest.Matchers.matchesPattern;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.nullValue;

import com.recallio.content.application.ContentImportService;
import com.recallio.live.application.CodeGameService;
import com.recallio.live.application.GuestPlayService;
import com.recallio.live.application.LiveGameService;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.GuestToken;
import com.recallio.live.domain.LiveGame;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGameStatus;
import com.recallio.live.domain.PlayerColor;
import com.recallio.user.UserRef;
import io.quarkus.narayana.jta.QuarkusTransaction;
import io.quarkus.test.common.http.TestHTTPResource;
import io.quarkus.test.junit.QuarkusTest;
import io.quarkus.websockets.next.BasicWebSocketConnector;
import io.quarkus.websockets.next.WebSocketClientConnection;
import io.restassured.http.ContentType;
import io.restassured.path.json.JsonPath;
import io.restassured.response.Response;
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
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * Jouer sans compte (ADR 0082), sur l'application démarrée. Aucune requête de ce test ne porte de JWT : l'invité passe
 * par les vraies routes et un vrai WebSocket, avec son seul jeton ; les comptes (l'hôte, un autre joueur) passent par les
 * services, comme autant de comptes distincts.
 *
 * <p>Ce qui dépend d'une longue attente ou d'un grand nombre d'essais (un jeton expiré, la limite d'essais ratés sans
 * compte, qui fermerait la porte aux invités des autres tests) est vérifié par {@code GuestPlayServiceTest} et
 * {@code GuestGameTest}, avec une horloge pilotée.
 */
@QuarkusTest
class GuestPlaySocketTest {

    private static final long TIMEOUT_SECONDS = 10;

    private static final String LOOKUPS = "/api/v1/code-games/lookups";
    private static final String JOINS = "/api/v1/code-games/joins";
    private static final String LIVE_GAMES = "/api/v1/live-games/";
    private static final String GUEST_TOKEN = LiveCallers.GUEST_TOKEN_HEADER;

    private static final int QUESTIONS = CodeGameSettings.MIN_QUESTIONS;

    /** Les bonnes réponses des QCM du document « quiz », par énoncé ; celles de « go » sont toujours le deuxième choix. */
    private static final Map<String, String> QUIZ_ANSWERS = Map.of(
            "Combien font 2 + 2 ?", "[1]",
            "Quelle est la couleur du ciel par beau temps ?", "[0]",
            "Quels nombres sont pairs ?", "[0, 2]",
            "Combien de jours compte une semaine ?", "[1]");

    /** Ce qu'un invité atteint, et rien d'autre (ADR 0082) ; le WebSocket de sa partie s'y ajoute. */
    private static final Set<String> GUEST_ROUTES = Set.of(
            "POST /api/v1/code-games/lookups",
            "POST /api/v1/code-games/joins",
            "GET /api/v1/live-games/{gameId}",
            "POST /api/v1/live-games/{gameId}/answers");

    /** Ce que tout visiteur atteint déjà sans compte (application.properties) : un jeton d'invité n'y change rien. */
    private static final List<String> PUBLIC_PREFIXES = List.of(
            "/api/v1/health",
            "/api/v1/subjects",
            "/api/v1/themes/",
            "/api/v1/public-profiles/",
            "/api/v1/funnel/visits",
            "/api/v1/sitemap.xml");

    @TestHTTPResource("/")
    URI baseUri;

    @Inject
    ContentImportService contentImport;

    @Inject
    CodeGameService codeGames;

    @Inject
    LiveGameService liveGames;

    @Inject
    GuestPlayService guestPlay;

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
    void shouldLetAGuestJoinAndPlayAWholeGameWithTwoAccountsThenKeepNothingOfHim() throws InterruptedException {
        UserRef host = user();
        UserRef lina = user();
        Snapshot opened = codeGames.open(host, settings(true, "quiz", "go"), "Sam", PlayerColor.RED);
        UUID gameId = opened.id();
        String code = codeOf(opened);
        String gameUrl = LIVE_GAMES + gameId;
        codeGames.join(lina, code, "Lina", PlayerColor.BLUE);
        liveGames.join(host, gameId);

        // Sans compte : ce que le code désigne, puis une place, sous un pseudo, avec son jeton.
        json("{\"code\": \"%s\"}".formatted(code))
                .post(LOOKUPS)
                .then()
                .statusCode(200)
                .body("hostName", equalTo("Sam"))
                .body("playerCount", equalTo(1));
        JsonPath joined = json("{\"code\": \"%s\", \"displayName\": \"  Zoé  Martin \", \"color\": \"ORANGE\"}"
                        .formatted(code))
                .post(JOINS)
                .then()
                .statusCode(200)
                .body("id", equalTo(gameId.toString()))
                .body("status", equalTo("LOBBY"))
                .body("settings.guestsAllowed", equalTo(true))
                .body("guestToken", matchesPattern("[A-Za-z0-9_-]{%d}".formatted(GuestToken.LENGTH)))
                .body("playerId", notNullValue())
                .extract()
                .jsonPath();
        String token = joined.getString("guestToken");
        String guestId = joined.getString("playerId");

        Client guest = connect(gameId, token);
        JsonPath lobby = guest.awaitPlayers(2);
        assertThat(lobby.getList("game.players.displayName")).containsExactly("Sam", "Zoé Martin");
        assertThat(lobby.getList("game.players.guest")).containsExactly(false, true);
        assertThat(lobby.getList("game.players.userId")).last().isEqualTo(guestId);
        assertThat(lobby.getString("game.players[1].color")).isEqualTo("ORANGE");
        assertThat(lobby.getMap("game"))
                .as("l'état diffusé ne porte aucun jeton")
                .doesNotContainKey("guestToken");
        assertThat(lobby.prettify()).doesNotContain(token);
        liveGames.join(lina, gameId);
        guest.awaitPlayers(3);
        asGuest(token).get(gameUrl).then().statusCode(200).body("players.size()", equalTo(3));

        // L'invité ne règle, ne lance, ne passe ni ne rejoue : ces routes ne connaissent que des comptes.
        asGuest(token)
                .contentType(ContentType.JSON)
                .body("{\"subjects\": [\"go\"]}")
                .put(gameUrl + "/settings")
                .then()
                .statusCode(401);
        asGuest(token).post(gameUrl + "/start").then().statusCode(401);
        asGuest(token).post(gameUrl + "/reveal").then().statusCode(401);
        asGuest(token).post(gameUrl + "/rematch").then().statusCode(401);
        assertThat(liveGames.game(host, gameId).status()).isEqualTo(LiveGameStatus.LOBBY);

        liveGames.start(host, gameId);
        // Une partie commencée ne se rejoint plus, avec ou sans compte.
        json("{\"code\": \"%s\", \"displayName\": \"Max\"}".formatted(code))
                .post(JOINS)
                .then()
                .statusCode(404)
                .body("code", equalTo("live.game-code-unknown"));

        for (int question = 0; question < QUESTIONS; question++) {
            JsonPath asked = guest.awaitRound("QUESTION", question);
            String right = rightAnswer(asked.getString("game.round.subject"), asked.getString("game.round.prompt"));

            // L'invité et l'hôte répondent juste, Lina faux : tous ont répondu, la correction n'attend pas.
            asGuest(token)
                    .contentType(ContentType.JSON)
                    .body("{\"question\": %d, \"selectedChoices\": %s}".formatted(question, right))
                    .post(gameUrl + "/answers")
                    .then()
                    .statusCode(200);
            liveGames.answer(host, gameId, question, selection(right));
            liveGames.answer(lina, gameId, question, Set.of(7));

            JsonPath revealed = guest.awaitRound("REVEAL", question);
            assertThat(revealed.getInt("game.round.reveal.correctCount")).isEqualTo(2);
            String zoe = "game.standings.find { it.guest }.";
            assertThat(revealed.getString(zoe + "displayName")).isEqualTo("Zoé Martin");
            assertThat(revealed.getString(zoe + "userId")).isEqualTo(guestId);
            assertThat(revealed.getInt(zoe + "lastPoints")).isBetween(500, 1_000);
        }

        JsonPath finished = guest.awaitStatus("FINISHED");
        assertThat(finished.getList("game.standings.displayName"))
                .hasSize(3)
                .last()
                .isEqualTo("Lina");
        assertThat(finished.getList("game.standings.correctCount")).containsExactlyInAnyOrder(QUESTIONS, QUESTIONS, 0);
        assertThat(finished.getList("game.standings.guest")).containsOnlyOnce(true);
        asGuest(token).get(gameUrl).then().statusCode(200).body("status", equalTo("FINISHED"));

        // En base : le classement entier, mais rien de l'invité que sa ligne, sous le nom « Invité ».
        await().atMost(Duration.ofSeconds(TIMEOUT_SECONDS))
                .until(() -> count("select count(*) from live_game_player where game_id = :id", gameId) == 3);
        assertThat(text(
                        "select string_agg(display_name || ':' || guest, ',' order by display_name)"
                                + " from live_game_player where game_id = :id",
                        gameId))
                .isEqualTo("Invité:true,Lina:false,Sam:false");
        assertThat(count("select count(*) from live_game_player where display_name like '%Zoé%'", null))
                .as("le pseudo d'un invité ne s'écrit nulle part")
                .isZero();
        assertThat(text("select host_id::text from live_game where id = :id", gameId))
                .isEqualTo(host.id().toString());
        assertThat(count("select count(*) from app_user where id = cast(:id as uuid)", UUID.fromString(guestId)))
                .as("un invité n'a pas de profil")
                .isZero();

        // L'hôte rejoue : l'invité l'apprend, mais son jeton ne vaut pas pour la partie suivante.
        Snapshot next = codeGames.rematch(host, gameId);
        assertThat(guest.nextMessage().getString("game.rematchGameId"))
                .isEqualTo(next.id().toString());
        asGuest(token).get(LIVE_GAMES + next.id()).then().statusCode(401);
        assertThat(next.players()).isEmpty();
        assertThat(liveGames.join(lina, next.id()).players()).hasSize(1);

        guest.connection().closeAndAwait();
        liveGames.leave(lina.id(), next.id());
        liveGames.leave(host.id(), gameId);
        liveGames.leave(lina.id(), gameId);
    }

    @Test
    void shouldLeaveEveryOtherRouteOfTheApiClosedToAGuest() {
        UserRef host = user();
        Snapshot opened = codeGames.open(host, settings(true, "quiz"), "Sam", PlayerColor.DEFAULT);
        liveGames.join(host, opened.id());
        String token = joinAsGuest(codeOf(opened), "Zoé").getString("guestToken");

        Map<String, Map<String, Object>> paths = given().get("/q/openapi?format=json")
                .then()
                .statusCode(200)
                .extract()
                .path("paths");
        List<String> reached = new ArrayList<>();
        List<String> closed = new ArrayList<>();
        paths.forEach((path, operations) -> operations.keySet().stream()
                .filter(method ->
                        Set.of("get", "post", "put", "patch", "delete").contains(method))
                .forEach(method -> {
                    String route = method.toUpperCase(Locale.ROOT) + " " + path;
                    if (PUBLIC_PREFIXES.stream().anyMatch(path::startsWith)) {
                        return;
                    }
                    String url = path.replace("{gameId}", opened.id().toString())
                            .replaceAll("\\{[^}]+}", UUID.randomUUID().toString());
                    RequestSpecification request = asGuest(token);
                    if (!"get".equals(method) && !"delete".equals(method)) {
                        request = request.contentType(ContentType.JSON).body("{\"code\": \"000000\"}");
                    }
                    int status = request.request(method.toUpperCase(Locale.ROOT), url)
                            .statusCode();
                    (status == 401 || status == 403 ? closed : reached).add(route);
                }));

        assertThat(closed).as("le reste de l'API").hasSizeGreaterThan(100);
        assertThat(reached)
                .as("un jeton d'invité n'ouvre que la liste fermée de l'ADR 0082")
                .containsExactlyInAnyOrderElementsOf(GUEST_ROUTES);
        // Rien n'a bougé : l'invité est toujours le seul à avoir rejoint la partie, qui attend.
        asGuest(token)
                .get(LIVE_GAMES + opened.id())
                .then()
                .statusCode(200)
                .body("status", equalTo("LOBBY"))
                .body("hostId", equalTo(host.id().toString()));
        liveGames.leave(host.id(), opened.id());
    }

    @Test
    void shouldRefuseATokenThatIsMissingInventedOrFromAnotherGame() {
        UserRef host = user();
        Snapshot game = codeGames.open(host, settings(true, "quiz"), "Sam", PlayerColor.DEFAULT);
        Snapshot other = codeGames.open(host, settings(true, "quiz"), "Sam", PlayerColor.DEFAULT);
        liveGames.join(host, game.id());
        liveGames.join(host, other.id());
        String token = joinAsGuest(codeOf(game), "Zoé").getString("guestToken");
        String otherToken = joinAsGuest(codeOf(other), "Max").getString("guestToken");
        String invented = "A".repeat(GuestToken.LENGTH);
        String answer = "{\"question\": 0, \"selectedChoices\": [0]}";

        asGuest(token).get(LIVE_GAMES + game.id()).then().statusCode(200);
        for (String refused : List.of(otherToken, invented, "", "x", token + "x")) {
            asGuest(refused).get(LIVE_GAMES + game.id()).then().statusCode(401);
            asGuest(refused)
                    .contentType(ContentType.JSON)
                    .body(answer)
                    .post(LIVE_GAMES + game.id() + "/answers")
                    .then()
                    .statusCode(401);
            // Le WebSocket est refusé avant le changement de protocole.
            asGuest(refused).get("/api/v1/live/" + game.id()).then().statusCode(401);
        }
        given().get(LIVE_GAMES + game.id()).then().statusCode(401);
        given().get("/api/v1/live/" + game.id()).then().statusCode(401);
        asGuest(token).get(LIVE_GAMES + other.id()).then().statusCode(401);
        asGuest(token).get(LIVE_GAMES + UUID.randomUUID()).then().statusCode(401);
        asGuest(token).get("/api/v1/live/pas-un-identifiant").then().statusCode(401);
        assertThatThrownBy(() -> connect(game.id(), otherToken))
                .as("le jeton d'une autre partie n'ouvre pas le direct de celle-ci")
                .isInstanceOf(RuntimeException.class);
        assertThatThrownBy(() -> connect(other.id(), token)).isInstanceOf(RuntimeException.class);
        // Un JWT invalide n'est pas un invité : il est refusé comme partout, même sur une route ouverte aux invités.
        given().header("Authorization", "Bearer pas-un-jwt")
                .contentType(ContentType.JSON)
                .body("{\"code\": \"%s\"}".formatted(codeOf(game)))
                .post(LOOKUPS)
                .then()
                .statusCode(401);
        // Ouvrir une partie demande un compte : l'hôte en a toujours un.
        asGuest(token)
                .contentType(ContentType.JSON)
                .body("{\"settings\": {\"subjects\": [\"quiz\"]}}")
                .post("/api/v1/code-games")
                .then()
                .statusCode(401);

        liveGames.leave(host.id(), game.id());
        liveGames.leave(host.id(), other.id());
    }

    @Test
    void shouldAnswerAGuestTheSameForAGameKeptForAccountsAndForAnUnknownCode() {
        UserRef host = user();
        Snapshot accountsOnly = codeGames.open(
                host, new CodeGameSettings(List.of("quiz"), QUESTIONS, 10, true, false), "Sam", PlayerColor.DEFAULT);
        liveGames.join(host, accountsOnly.id());

        Set<String> bodies = new HashSet<>();
        for (String code : List.of("000000", "12ab", codeOf(accountsOnly))) {
            for (String route : List.of(LOOKUPS, JOINS)) {
                Response refusal = json("{\"code\": \"%s\", \"displayName\": \"Zoé\"}".formatted(code))
                        .post(route);
                refusal.then().statusCode(404).body("code", equalTo("live.game-code-unknown"));
                bodies.add(refusal.jsonPath().getString("title") + "|"
                        + refusal.jsonPath().getString("detail"));
            }
        }

        assertThat(bodies).as("la même réponse dans tous les cas").hasSize(1);
        assertThat(liveGames.game(host, accountsOnly.id()).players()).hasSize(1);
        // Un compte la trouve : le réglage ne ferme la porte qu'aux invités.
        assertThat(codeGames.lookup(user(), codeOf(accountsOnly)).hostName()).isEqualTo("Sam");
        liveGames.leave(host.id(), accountsOnly.id());
    }

    @Test
    void shouldValidateAndDeduplicateTheNameOfAGuestAndLimitTheSeats() {
        UserRef host = user();
        Snapshot game = codeGames.open(host, settings(true, "quiz"), "Sam", PlayerColor.DEFAULT);
        String code = codeOf(game);
        liveGames.join(host, game.id());

        // Sans compte, pas de profil d'où tirer un nom : le pseudo est obligatoire, et fait de lettres et de chiffres.
        for (String invalid : List.of(
                "{\"code\": \"%s\"}",
                "{\"code\": \"%s\", \"displayName\": \"   \"}",
                "{\"code\": \"%s\", \"displayName\": \"<b>Zoé</b>\"}",
                "{\"code\": \"%s\", \"displayName\": \"Zoé\\nMartin;\"}")) {
            json(invalid.formatted(code))
                    .post(JOINS)
                    .then()
                    .statusCode(422)
                    .body("code", equalTo("live.guest-name-invalid"));
        }
        json("{\"code\": \"%s\", \"displayName\": \"%s\"}".formatted(code, "x".repeat(31)))
                .post(JOINS)
                .then()
                .statusCode(400);
        json("{\"code\": \"%s\", \"displayName\": \"Zoé\", \"color\": \"ROSE\"}".formatted(code))
                .post(JOINS)
                .then()
                .statusCode(400);

        // Deux invités du même pseudo, et l'un qui prend celui de l'hôte.
        JsonPath first = joinAsGuest(code, "Zoé");
        JsonPath second = joinAsGuest(code, "zoé");
        JsonPath third = joinAsGuest(code, "SAM");
        assertThat(first.getString("playerId")).isNotEqualTo(second.getString("playerId"));
        assertThat(first.getString("guestToken")).isNotEqualTo(second.getString("guestToken"));
        assertThat(first.getString("code")).isEqualTo(code);
        assertThat(liveGames.game(host, game.id()).players())
                .as("une place n'est pas une connexion")
                .hasSize(1);
        for (JsonPath joined : List.of(first, second, third)) {
            connectGuest(game.id(), joined);
        }
        assertThat(liveGames.game(host, game.id()).players())
                .extracting(LiveGame.PlayerView::displayName)
                .containsExactly("Sam", "Zoé", "zoé 2", "SAM 2");

        // La limite de places vaut pour les invités comme pour les comptes.
        for (int seat = 4; seat < LiveGame.MAX_PLAYERS; seat++) {
            joinAsGuest(code, "Invité");
        }
        json("{\"code\": \"%s\", \"displayName\": \"Trop\"}".formatted(code))
                .post(JOINS)
                .then()
                .statusCode(409)
                .body("code", equalTo("live.game-full"));
        liveGames.leave(host.id(), game.id());
    }

    @Test
    void shouldLetAGuestComeBackToAStartedGameWithHisToken() throws InterruptedException {
        UserRef host = user();
        Snapshot game = codeGames.open(host, settings(true, "quiz", "go"), "Sam", PlayerColor.DEFAULT);
        String token = joinAsGuest(codeOf(game), "Zoé").getString("guestToken");
        liveGames.join(host, game.id());
        Client first = connect(game.id(), token);
        first.awaitPlayers(2);
        liveGames.start(host, game.id());
        String prompt = first.awaitRound("QUESTION", 0).getString("game.round.prompt");

        // La connexion tombe en pleine question : la partie continue sans elle, la place reste.
        first.connection().closeAndAwait();
        await().atMost(Duration.ofSeconds(TIMEOUT_SECONDS))
                .until(() -> liveGames.game(host, game.id()).players().size() == 1);

        Client back = connect(game.id(), token);
        JsonPath resumed = back.nextMessage();
        assertThat(resumed.getString("game.status")).isEqualTo("QUESTION");
        assertThat(resumed.getString("game.round.prompt")).isEqualTo(prompt);
        assertThat(resumed.getMap("game.round.reveal")).isNull();
        assertThat(resumed.getList("game.players.displayName")).containsExactly("Sam", "Zoé");
        asGuest(token)
                .contentType(ContentType.JSON)
                .body("{\"question\": 0, \"selectedChoices\": [0]}")
                .post(LIVE_GAMES + game.id() + "/answers")
                .then()
                .statusCode(200);

        // L'hôte parti en cours de partie, elle va à son terme, même avec un invité pour seul joueur.
        liveGames.leave(host.id(), game.id());
        assertThat(back.awaitRound("QUESTION", 1).getString("game.hostId"))
                .isEqualTo(host.id().toString());
        back.connection().closeAndAwait();
        await().atMost(Duration.ofSeconds(TIMEOUT_SECONDS))
                .until(() -> asGuest(token).get(LIVE_GAMES + game.id()).statusCode() == 401);
    }

    @Test
    void shouldCloseTheLobbyAndItsConnectionsWhenTheHostLeavesOnlyGuestsBehind() throws InterruptedException {
        UserRef host = user();
        Snapshot game = codeGames.open(host, settings(true, "quiz"), "Sam", PlayerColor.DEFAULT);
        String token = joinAsGuest(codeOf(game), "Zoé").getString("guestToken");
        liveGames.join(host, game.id());
        BlockingQueue<Integer> closeCodes = new LinkedBlockingQueue<>();
        Client guest = connect(game.id(), token, closeCodes);
        guest.awaitPlayers(2);

        liveGames.leave(host.id(), game.id());

        assertThat(closeCodes.poll(TIMEOUT_SECONDS, TimeUnit.SECONDS))
                .as("un invité ne devient pas l'hôte : la salle ferme")
                .isEqualTo(LiveGameSocket.CLOSE_GONE);
        asGuest(token).get(LIVE_GAMES + game.id()).then().statusCode(401);
        json("{\"code\": \"%s\"}".formatted(codeOf(game)))
                .post(LOOKUPS)
                .then()
                .statusCode(404)
                .body("code", equalTo("live.game-code-unknown"))
                .body("guestToken", nullValue());
    }

    /** Une place n'est pas une connexion : l'invité se connecte, pour que son pseudo paraisse parmi les joueurs. */
    private void connectGuest(UUID gameId, JsonPath joined) {
        guestPlay.connect(
                guestPlay.guest(gameId, joined.getString("guestToken")).orElseThrow());
    }

    private JsonPath joinAsGuest(String code, String displayName) {
        return json("{\"code\": \"%s\", \"displayName\": \"%s\"}".formatted(code, displayName))
                .post(JOINS)
                .then()
                .statusCode(200)
                .extract()
                .jsonPath();
    }

    private static RequestSpecification asGuest(String token) {
        return given().header(GUEST_TOKEN, token);
    }

    private static String rightAnswer(String subject, String prompt) {
        return "go".equals(subject) ? "[1]" : Objects.requireNonNull(QUIZ_ANSWERS.get(prompt), "QCM inattendu");
    }

    private static Set<Integer> selection(String json) {
        return Set.copyOf(JsonPath.from("{\"selected\": %s}".formatted(json)).getList("selected", Integer.class));
    }

    private static RequestSpecification json(String body) {
        return given().contentType(ContentType.JSON).body(body);
    }

    private static CodeGameSettings settings(boolean hostPlays, String... subjects) {
        return new CodeGameSettings(List.of(subjects), QUESTIONS, 10, hostPlays);
    }

    private static UserRef user() {
        return new UserRef(UUID.randomUUID(), ZoneOffset.UTC);
    }

    private static String codeOf(Snapshot lobby) {
        return Objects.requireNonNull(lobby.code(), "partie sans code").value();
    }

    private Client connect(UUID gameId, String token) {
        return connect(gameId, token, new LinkedBlockingQueue<>());
    }

    /** Le jeton voyage comme le JWT d'un compte : dans le sous-protocole, que le serveur replace en en-tête. */
    private Client connect(UUID gameId, String token, BlockingQueue<Integer> closeCodes) {
        BlockingQueue<String> messages = new LinkedBlockingQueue<>();
        WebSocketClientConnection connection = BasicWebSocketConnector.create()
                .baseUri(baseUri)
                .path("/api/v1/live/" + gameId)
                .addSubprotocol("bearer-token-carrier")
                .addSubprotocol("quarkus-http-upgrade#" + GUEST_TOKEN + "#" + token)
                .onTextMessage((client, message) -> messages.add(message))
                .onClose((client, reason) -> closeCodes.add(reason.getCode()))
                .connectAndAwait();
        return new Client(connection, messages);
    }

    private long count(String sql, @Nullable UUID id) {
        return QuarkusTransaction.requiringNew().call(() -> {
            var query = entityManager.createNativeQuery(sql);
            if (id != null) {
                query.setParameter("id", id);
            }
            return ((Number) query.getSingleResult()).longValue();
        });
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

        JsonPath awaitStatus(String status) throws InterruptedException {
            while (true) {
                JsonPath message = nextMessage();
                if (status.equals(message.getString("game.status"))) {
                    return message;
                }
            }
        }

        JsonPath awaitRound(String status, int index) throws InterruptedException {
            while (true) {
                JsonPath message = awaitStatus(status);
                if (message.getInt("game.round.index") == index) {
                    return message;
                }
            }
        }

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
