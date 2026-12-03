package com.recallio.live.api;

import com.recallio.live.api.LiveDtos.AnswerLiveQuestionRequest;
import com.recallio.live.api.LiveDtos.CodeGameSettingsRequest;
import com.recallio.live.api.LiveDtos.LiveGameDto;
import com.recallio.live.application.CodeGameService;
import com.recallio.live.application.GuestPlayService;
import com.recallio.live.application.LiveGameService;
import com.recallio.platform.api.ProblemDetail;
import com.recallio.user.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.PermitAll;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.HeaderParam;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.net.URI;
import java.time.Clock;
import java.util.Set;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jspecify.annotations.Nullable;

/**
 * Une partie live, celle d'un groupe ou une partie à code : la lire, la démarrer (l'hôte), répondre aux questions. On la
 * suit en direct sur le WebSocket {@code /api/v1/live/{gameId}} ({@link LiveGameSocket}), qui diffuse chaque changement.
 * Pour une partie à code (ADR 0080), l'hôte en change aussi les réglages et la rejoue ; pour toute partie, il peut
 * passer à la réponse sans attendre la fin du chrono.
 *
 * <p>Tout demande un compte, sauf lire la partie et y répondre ({@link PermitAll}) : un invité le fait avec le jeton de
 * sa place, dans l'en-tête {@code X-Guest-Token} (ADR 0082). Sans JWT ni jeton valable pour cette partie, ces deux routes
 * répondent 401, comme les autres.
 */
@Path("/api/v1/live-games/{gameId}")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Live", description = "Parties synchronisées en temps réel")
@SecurityRequirement(name = "SecurityScheme")
public class LiveGamesResource {

    private static final String GUEST_TOKEN_DESCRIPTION =
            "Le jeton d'un invité, reçu en rejoignant la partie sans compte ; ignoré avec un compte";

    private final LiveGameService games;
    private final CodeGameService codeGames;
    private final GuestPlayService guestPlay;
    private final LiveCallers callers;
    private final CurrentUser currentUser;
    private final Clock clock;

    public LiveGamesResource(
            LiveGameService games,
            CodeGameService codeGames,
            GuestPlayService guestPlay,
            LiveCallers callers,
            CurrentUser currentUser,
            Clock clock) {
        this.games = games;
        this.codeGames = codeGames;
        this.guestPlay = guestPlay;
        this.callers = callers;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    @GET
    @PermitAll
    @Operation(
            operationId = "getLiveGame",
            summary = "L'état de la partie à cet instant. Avec un compte, ou avec le jeton d'un invité de cette partie")
    @APIResponse(responseCode = "200", description = "La partie")
    @APIResponse(responseCode = "401", description = "Ni compte, ni jeton d'invité valable pour cette partie")
    @APIResponse(
            responseCode = "404",
            description = "Partie inconnue ou fermée, ou que l'utilisateur ne peut pas voir",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public LiveGameDto getLiveGame(
            @PathParam("gameId") UUID gameId,
            @Parameter(description = GUEST_TOKEN_DESCRIPTION) @HeaderParam(LiveCallers.GUEST_TOKEN_HEADER) @Nullable
                    String guestToken) {
        return LiveGameDto.from(
                callers.account()
                        .map(user -> games.game(user, gameId))
                        .orElseGet(() -> guestPlay.game(callers.guest(gameId, guestToken))),
                clock.instant());
    }

    @POST
    @Path("/start")
    @Operation(
            operationId = "startLiveGame",
            summary = "Démarre la partie : la première question est posée à tous (hôte seulement)")
    @APIResponse(responseCode = "200", description = "La partie démarrée")
    @APIResponse(
            responseCode = "403",
            description = "L'utilisateur n'est pas l'hôte",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Partie inconnue ou fermée, ou que l'utilisateur ne peut pas voir",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "La partie a déjà démarré, ou l'hôte la présente et personne ne l'a rejointe",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "422",
            description = "Pas assez de questions à choix dans les sujets de la partie",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public LiveGameDto startLiveGame(@PathParam("gameId") UUID gameId) {
        return LiveGameDto.from(games.start(currentUser.get(), gameId), clock.instant());
    }

    @POST
    @Path("/answers")
    @PermitAll
    @Consumes(MediaType.APPLICATION_JSON)
    @Operation(
            operationId = "answerLiveQuestion",
            summary =
                    "Répond à la question en cours ; seule la première réponse compte, la correction vient à la fin du"
                            + " chrono. Avec un compte, ou avec le jeton d'un invité de cette partie")
    @APIResponse(responseCode = "200", description = "Réponse enregistrée")
    @APIResponse(responseCode = "401", description = "Ni compte, ni jeton d'invité valable pour cette partie")
    @APIResponse(
            responseCode = "400",
            description = "Requête invalide",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Partie inconnue ou fermée, ou que l'utilisateur ne peut pas voir",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "La question n'attend plus de réponse, ou l'utilisateur n'est pas connecté à la partie",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public LiveGameDto answerLiveQuestion(
            @PathParam("gameId") UUID gameId,
            @Parameter(description = GUEST_TOKEN_DESCRIPTION) @HeaderParam(LiveCallers.GUEST_TOKEN_HEADER) @Nullable
                    String guestToken,
            @Valid @NotNull AnswerLiveQuestionRequest request) {
        Set<Integer> selected = Set.copyOf(request.selectedChoices());
        return LiveGameDto.from(
                callers.account()
                        .map(user -> games.answer(user, gameId, request.question(), selected))
                        .orElseGet(() ->
                                guestPlay.answer(callers.guest(gameId, guestToken), request.question(), selected)),
                clock.instant());
    }

    @PUT
    @Path("/settings")
    @Consumes(MediaType.APPLICATION_JSON)
    @Operation(
            operationId = "updateCodeGameSettings",
            summary = "Change les réglages d'une partie à code, tant qu'elle n'a pas démarré (hôte seulement)")
    @APIResponse(responseCode = "200", description = "La partie, avec ses nouveaux réglages")
    @APIResponse(
            responseCode = "400",
            description = "Réglages hors bornes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "403",
            description = "L'utilisateur n'est pas l'hôte",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Partie inconnue ou fermée, ou que l'utilisateur ne peut pas voir",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "La partie a déjà démarré",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "422",
            description = "Un des sujets n'est pas publié, ou la partie est celle d'un groupe",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public LiveGameDto updateCodeGameSettings(
            @PathParam("gameId") UUID gameId, @Valid @NotNull CodeGameSettingsRequest request) {
        return LiveGameDto.from(
                codeGames.updateSettings(currentUser.get(), gameId, request.toSettings()), clock.instant());
    }

    @POST
    @Path("/reveal")
    @Operation(
            operationId = "revealLiveQuestion",
            summary = "Passe à la réponse sans attendre la fin du chrono (hôte seulement)")
    @APIResponse(responseCode = "200", description = "La partie, sur la correction de la question")
    @APIResponse(
            responseCode = "403",
            description = "L'utilisateur n'est pas l'hôte",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Partie inconnue ou fermée, ou que l'utilisateur ne peut pas voir",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "Aucune question n'attend de réponse",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public LiveGameDto revealLiveQuestion(@PathParam("gameId") UUID gameId) {
        return LiveGameDto.from(games.skipToReveal(currentUser.get(), gameId), clock.instant());
    }

    @POST
    @Path("/rematch")
    @Operation(
            operationId = "rematchCodeGame",
            summary = "Ouvre une partie aux mêmes réglages où les joueurs de celle-ci ont déjà leur place (hôte"
                    + " seulement) ; un second appel rend la même")
    @APIResponse(
            responseCode = "201",
            description = "La nouvelle partie, en salle d'attente, avec son propre code",
            content = @Content(schema = @Schema(implementation = LiveGameDto.class)))
    @APIResponse(
            responseCode = "403",
            description = "L'utilisateur n'est pas l'hôte",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Partie inconnue ou fermée, ou que l'utilisateur ne peut pas voir",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "La partie n'est pas finie, ou le compte ou l'instance a trop de parties ouvertes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "422",
            description = "La partie est celle d'un groupe",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public Response rematchCodeGame(@PathParam("gameId") UUID gameId) {
        LiveGameDto game = LiveGameDto.from(codeGames.rematch(currentUser.get(), gameId), clock.instant());
        return Response.created(URI.create("/api/v1/live-games/" + game.id()))
                .entity(game)
                .build();
    }
}
