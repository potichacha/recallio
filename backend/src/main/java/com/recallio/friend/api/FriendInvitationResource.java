package com.recallio.friend.api;

import com.recallio.friend.application.FriendInvitationService;
import com.recallio.friend.application.FriendInvitationService.CreatedInvitation;
import com.recallio.friend.application.FriendInvitationService.Preview;
import com.recallio.friend.domain.FriendInvitation;
import com.recallio.platform.api.ProblemDetail;
import com.recallio.user.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.util.Optional;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jspecify.annotations.Nullable;

/**
 * Le lien d'invitation de l'utilisateur (ADR 0081) : un seul à la fois. Son jeton n'est rendu qu'à sa création, et
 * voyage ensuite dans le corps des requêtes, jamais dans une adresse : il n'arrive dans aucun journal.
 */
@Path("/api/v1/me/friend-invitation")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Amis")
@SecurityRequirement(name = "SecurityScheme")
public class FriendInvitationResource {

    private final FriendInvitationService invitations;
    private final CurrentUser currentUser;

    public FriendInvitationResource(FriendInvitationService invitations, CurrentUser currentUser) {
        this.invitations = invitations;
        this.currentUser = currentUser;
    }

    @GET
    @Operation(
            operationId = "getFriendInvitation",
            summary = "Le lien d'invitation en cours de l'utilisateur : s'il en a un, et jusqu'à quand")
    @APIResponse(responseCode = "200", description = "Son lien, sans le jeton ; inactif s'il n'en a pas ou plus")
    public FriendInvitationDto getFriendInvitation() {
        return FriendInvitationDto.from(invitations.current(currentUser.get()));
    }

    @POST
    @Operation(
            operationId = "createFriendInvitation",
            summary = "Crée le lien d'invitation de l'utilisateur ; s'il en avait un, celui-ci le remplace")
    @APIResponse(
            responseCode = "201",
            description = "Le lien, avec son jeton : il ne sera plus jamais rendu",
            content = @Content(schema = @Schema(implementation = CreatedFriendInvitationDto.class)))
    public Response createFriendInvitation() {
        CreatedInvitation created = invitations.create(currentUser.get());
        return Response.status(Response.Status.CREATED)
                .entity(CreatedFriendInvitationDto.from(created))
                .build();
    }

    @DELETE
    @Operation(
            operationId = "revokeFriendInvitation",
            summary = "Révoque le lien d'invitation ; les amitiés déjà ouvertes restent")
    @APIResponse(responseCode = "204", description = "Le lien ne marche plus ; sans effet s'il n'y en avait pas")
    public void revokeFriendInvitation() {
        invitations.revoke(currentUser.get());
    }

    @POST
    @Path("/checks")
    @Consumes(MediaType.APPLICATION_JSON)
    @Operation(
            operationId = "checkFriendInvitation",
            summary = "Dit qui invite, sans rien accepter ; un essai raté compte")
    @APIResponse(responseCode = "200", description = "Le lien marche : le nom affiché de celui qui invite")
    @APIResponse(
            responseCode = "409",
            description = "C'est son propre lien",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "422",
            description = "Le lien ne marche pas : inconnu, mal formé, expiré, révoqué ou remplacé, sans dire lequel",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "429",
            description = "Trop de liens ratés dans l'heure",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public FriendInvitationPreviewDto checkFriendInvitation(@Valid @NotNull FriendInvitationTokenDto request) {
        return FriendInvitationPreviewDto.from(invitations.check(currentUser.get(), request.token()));
    }

    @Schema(name = "FriendInvitation")
    public record FriendInvitationDto(
            @Schema(description = "Vrai si l'utilisateur a un lien qui marche")
            boolean active,

            @Schema(description = "L'expiration du lien ; absente sans lien actif", nullable = true) @Nullable
            Instant expiresAt) {

        static FriendInvitationDto from(Optional<FriendInvitation> invitation) {
            return invitation
                    .map(current -> new FriendInvitationDto(true, current.expiresAt()))
                    .orElseGet(() -> new FriendInvitationDto(false, null));
        }
    }

    @Schema(name = "CreatedFriendInvitation")
    public record CreatedFriendInvitationDto(
            @Schema(description = "Le jeton à mettre dans le lien : seul l'écran qui le reçoit le connaît")
            String token,

            Instant expiresAt) {

        static CreatedFriendInvitationDto from(CreatedInvitation created) {
            return new CreatedFriendInvitationDto(
                    created.token().value(), created.invitation().expiresAt());
        }

        /** Le jeton ne s'écrit ni dans un message d'erreur ni dans un log. */
        @Override
        public String toString() {
            return "CreatedFriendInvitationDto[***]";
        }
    }

    @Schema(name = "FriendInvitationPreview")
    public record FriendInvitationPreviewDto(
            @Schema(description = "Le nom affiché de celui qui invite : la seule chose que le lien montre de lui")
            String inviterName,

            @Schema(description = "Vrai s'ils sont déjà amis : accepter ne changerait rien")
            boolean alreadyFriends) {

        static FriendInvitationPreviewDto from(Preview preview) {
            return new FriendInvitationPreviewDto(preview.inviterName(), preview.alreadyFriends());
        }
    }
}
