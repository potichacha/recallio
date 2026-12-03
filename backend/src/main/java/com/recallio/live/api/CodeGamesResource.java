package com.recallio.live.api;

import com.recallio.live.api.LiveDtos.CodeGameLookupDto;
import com.recallio.live.api.LiveDtos.JoinCodeGameRequest;
import com.recallio.live.api.LiveDtos.JoinedCodeGameDto;
import com.recallio.live.api.LiveDtos.LiveGameDto;
import com.recallio.live.api.LiveDtos.LookUpCodeGameRequest;
import com.recallio.live.api.LiveDtos.OpenCodeGameRequest;
import com.recallio.live.application.CodeGameService;
import com.recallio.live.application.GuestPlayService;
import com.recallio.live.domain.PlayerColor;
import com.recallio.platform.api.ProblemDetail;
import com.recallio.user.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.annotation.security.PermitAll;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.net.URI;
import java.time.Clock;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jspecify.annotations.Nullable;

/**
 * Les parties à code (ADR 0080) : en ouvrir une, la trouver et la rejoindre par son code à six chiffres. Le code voyage
 * dans le corps de la requête, jamais dans l'adresse. Une fois rejointe, la partie se suit et se joue par son identifiant
 * ({@link LiveGamesResource}, {@link LiveGameSocket}), comme celle d'un groupe.
 *
 * <p>Tout demande un compte, sauf chercher un code et rejoindre sa partie ({@link PermitAll}) : sans JWT, on y entre en
 * invité, avec un pseudo, et l'on reçoit le jeton de sa place (ADR 0082). Ouvrir une partie reste réservé aux comptes.
 */
@Path("/api/v1/code-games")
@Authenticated
@Consumes(MediaType.APPLICATION_JSON)
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Live", description = "Parties synchronisées en temps réel")
@SecurityRequirement(name = "SecurityScheme")
public class CodeGamesResource {

    private final CodeGameService codeGames;
    private final GuestPlayService guestPlay;
    private final LiveCallers callers;
    private final CurrentUser currentUser;
    private final Clock clock;

    public CodeGamesResource(
            CodeGameService codeGames,
            GuestPlayService guestPlay,
            LiveCallers callers,
            CurrentUser currentUser,
            Clock clock) {
        this.codeGames = codeGames;
        this.guestPlay = guestPlay;
        this.callers = callers;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    @POST
    @Operation(
            operationId = "openCodeGame",
            summary = "Ouvre une partie à code sur un ou plusieurs sujets, dont l'utilisateur est l'hôte")
    @APIResponse(
            responseCode = "201",
            description = "La partie ouverte, en salle d'attente, avec son code à six chiffres",
            content = @Content(schema = @Schema(implementation = LiveGameDto.class)))
    @APIResponse(
            responseCode = "400",
            description = "Réglages hors bornes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "Le compte a déjà trop de parties ouvertes, ou l'instance en compte trop",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "422",
            description = "Un des sujets n'existe pas, ou n'est pas publié",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public Response openCodeGame(@Valid @NotNull OpenCodeGameRequest request) {
        LiveGameDto game = LiveGameDto.from(
                codeGames.open(
                        currentUser.get(),
                        request.settings().toSettings(),
                        request.displayName(),
                        colorOr(request.color())),
                clock.instant());
        return Response.created(URI.create("/api/v1/live-games/" + game.id()))
                .entity(game)
                .build();
    }

    @POST
    @Path("/lookups")
    @PermitAll
    @Operation(
            operationId = "lookUpCodeGame",
            summary = "Ce que le code désigne, sans rejoindre la partie : son hôte, ses sujets, ses joueurs présents."
                    + " Avec ou sans compte")
    @APIResponse(responseCode = "200", description = "La partie que ce code ouvre")
    @APIResponse(
            responseCode = "400",
            description = "Requête invalide",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Code inconnu, mal formé, expiré, ou d'une partie déjà commencée ; sans compte, aussi celui"
                    + " d'une partie réservée aux comptes : la même réponse",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "429",
            description = "Trop de codes ratés, par ce compte ou, sans compte, par l'ensemble des visiteurs : réessayer"
                    + " dans quelques minutes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public CodeGameLookupDto lookUpCodeGame(@Valid @NotNull LookUpCodeGameRequest request) {
        return CodeGameLookupDto.from(callers.account()
                .map(user -> codeGames.lookup(user, request.code()))
                .orElseGet(() -> guestPlay.lookup(request.code())));
    }

    @POST
    @Path("/joins")
    @PermitAll
    @Operation(
            operationId = "joinCodeGame",
            summary =
                    "Rejoint la partie de ce code, avec un pseudo et une couleur. Avec un compte, la refaire les met à"
                            + " jour. Sans compte, on entre en invité : le pseudo est obligatoire, et la réponse porte le jeton"
                            + " de la place, à renvoyer dans l'en-tête X-Guest-Token")
    @APIResponse(
            responseCode = "200",
            description = "La partie, où l'appelant a désormais sa place, et son identifiant de joueur")
    @APIResponse(
            responseCode = "400",
            description = "Requête invalide",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "404",
            description = "Code inconnu, mal formé, expiré, ou d'une partie déjà commencée ; sans compte, aussi celui"
                    + " d'une partie réservée aux comptes : la même réponse",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "La partie est complète",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "422",
            description = "Sans compte : pseudo absent, ou fait d'autre chose que de lettres et de chiffres",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "429",
            description = "Trop de codes ratés, par ce compte ou, sans compte, par l'ensemble des visiteurs : réessayer"
                    + " dans quelques minutes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public JoinedCodeGameDto joinCodeGame(@Valid @NotNull JoinCodeGameRequest request) {
        return callers.account()
                .map(user -> JoinedCodeGameDto.account(
                        codeGames.join(user, request.code(), request.displayName(), colorOr(request.color())),
                        user.id(),
                        clock.instant()))
                .orElseGet(() -> JoinedCodeGameDto.guest(
                        guestPlay.join(request.code(), request.displayName(), colorOr(request.color())),
                        clock.instant()));
    }

    private static PlayerColor colorOr(@Nullable PlayerColor color) {
        return color == null ? PlayerColor.DEFAULT : color;
    }
}
