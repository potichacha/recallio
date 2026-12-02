package com.recallio.friend.api;

import com.recallio.friend.application.FriendInvitationService;
import com.recallio.friend.application.FriendInvitationService.Accepted;
import com.recallio.friend.application.FriendService;
import com.recallio.friend.application.FriendService.FriendView;
import com.recallio.friend.application.FriendService.Friends;
import com.recallio.friend.application.FriendService.League;
import com.recallio.friend.application.FriendService.LeagueEntry;
import com.recallio.friend.domain.DuoStreak;
import com.recallio.friend.domain.Friendship;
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
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.media.Content;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jspecify.annotations.Nullable;

/**
 * Les amis de l'utilisateur (ADR 0081) : leur liste avec la série à deux, la ligue de la semaine, et l'acceptation d'une
 * invitation. Un ami se désigne par l'identifiant de l'amitié, jamais par celui de son compte ; le jeton d'une
 * invitation voyage dans le corps de la requête, jamais dans l'adresse.
 */
@Path("/api/v1/me/friends")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Amis", description = "Amis, série à deux, quête à deux et ligue de la semaine")
@SecurityRequirement(name = "SecurityScheme")
public class FriendsResource {

    private final FriendService friends;
    private final FriendInvitationService invitations;
    private final CurrentUser currentUser;

    public FriendsResource(FriendService friends, FriendInvitationService invitations, CurrentUser currentUser) {
        this.friends = friends;
        this.invitations = invitations;
        this.currentUser = currentUser;
    }

    @GET
    @Operation(
            operationId = "getMyFriends",
            summary = "Les amis de l'utilisateur, chacun avec la série à deux et ses jours tenus de la semaine")
    @APIResponse(
            responseCode = "200",
            description = "Ses amis, la plus longue série à deux d'abord ; aucun s'il n'en a pas. La liste n'est pas"
                    + " paginée : elle est bornée par le nombre maximal d'amis")
    public FriendsDto getMyFriends() {
        return FriendsDto.from(friends.friends(currentUser.get()));
    }

    @GET
    @Path("/league")
    @Operation(
            operationId = "getFriendLeague",
            summary = "La ligue de la semaine : l'utilisateur et ses amis, classés sur leurs jours tenus")
    @APIResponse(responseCode = "200", description = "La ligue ; aucune ligne sans ami")
    public FriendLeagueDto getFriendLeague() {
        return FriendLeagueDto.from(friends.league(currentUser.get()));
    }

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Operation(
            operationId = "acceptFriendInvitation",
            summary = "Accepte une invitation : l'amitié est réciproque aussitôt")
    @APIResponse(
            responseCode = "201",
            description = "Ils sont amis",
            content = @Content(schema = @Schema(implementation = AcceptedFriendDto.class)))
    @APIResponse(
            responseCode = "200",
            description = "Ils étaient déjà amis : rien ne change",
            content = @Content(schema = @Schema(implementation = AcceptedFriendDto.class)))
    @APIResponse(
            responseCode = "409",
            description = "C'est son propre lien, ou l'un des deux a déjà le nombre maximal d'amis",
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
    public Response acceptFriendInvitation(@Valid @NotNull FriendInvitationTokenDto request) {
        Accepted accepted = invitations.accept(currentUser.get(), request.token());
        return Response.status(accepted.created() ? Response.Status.CREATED : Response.Status.OK)
                .entity(AcceptedFriendDto.from(accepted))
                .build();
    }

    @DELETE
    @Path("/{friendshipId}")
    @Operation(
            operationId = "removeFriend",
            summary = "Retire un ami : l'amitié cesse pour les deux, sans prévenir, avec leurs quêtes à deux")
    @APIResponse(responseCode = "204", description = "L'ami est retiré")
    @APIResponse(
            responseCode = "404",
            description = "Amitié inconnue, ou qui n'est pas l'une des siennes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public void removeFriend(@PathParam("friendshipId") UUID friendshipId) {
        friends.remove(currentUser.get(), friendshipId);
    }

    @Schema(name = "Friends")
    public record FriendsDto(
            @Schema(description = "Lundi de la semaine en cours, dans le fuseau de l'utilisateur")
            LocalDate weekStart,

            @Schema(description = "Dimanche de la semaine") LocalDate weekEnd,

            @Schema(description = "Le nombre maximal d'amis")
            int maxFriends,

            @Schema(description = "La plus longue série à deux d'abord")
            List<FriendDto> friends) {

        static FriendsDto from(Friends friends) {
            return new FriendsDto(
                    friends.week().monday(),
                    friends.week().sunday(),
                    Friendship.MAX_FRIENDS,
                    friends.friends().stream().map(FriendDto::from).toList());
        }
    }

    @Schema(name = "Friend", description = "Ce qu'on voit d'un ami : son nom affiché et ses jours tenus, rien d'autre")
    public record FriendDto(
            @Schema(description = "L'identifiant de l'amitié, le même pour les deux amis")
            UUID friendshipId,

            String displayName,

            @Schema(description = "Depuis quand ils sont amis")
            Instant since,

            DuoStreakDto duoStreak,

            @Schema(
                    description = "Du lundi au dimanche de la semaine de l'utilisateur : vrai pour chaque jour où"
                            + " l'ami a tenu son objectif")
            List<Boolean> week,

            @Schema(description = "Les jours tenus par l'ami cette semaine, de 0 à 7")
            int heldDays) {

        static FriendDto from(FriendView friend) {
            return new FriendDto(
                    friend.friendship().id(),
                    friend.displayName(),
                    friend.friendship().since(),
                    DuoStreakDto.from(friend.streak()),
                    friend.week(),
                    (int) friend.week().stream().filter(Boolean::booleanValue).count());
        }
    }

    @Schema(
            name = "DuoStreak",
            description = "La série à deux : calculée à la lecture, un gel de streak n'y compte pas")
    public record DuoStreakDto(
            @Schema(
                    description =
                            "Les jours consécutifs où les deux amis ont tenu leur objectif, chacun dans son fuseau")
            int days,

            @Schema(description = "Vrai si l'utilisateur a tenu son jour")
            boolean meDoneToday,

            @Schema(description = "Vrai si l'ami a tenu le sien, dans son fuseau")
            boolean friendDoneToday) {

        static DuoStreakDto from(DuoStreak streak) {
            return new DuoStreakDto(streak.days(), streak.meDoneToday(), streak.friendDoneToday());
        }
    }

    @Schema(name = "FriendLeague")
    public record FriendLeagueDto(
            @Schema(description = "Lundi de la semaine en cours, dans le fuseau de l'utilisateur")
            LocalDate weekStart,

            @Schema(description = "Dimanche de la semaine") LocalDate weekEnd,

            @Schema(description = "Du premier au dernier ; les ex æquo partagent leur rang. Vide sans ami")
            List<FriendLeagueEntryDto> entries) {

        static FriendLeagueDto from(League league) {
            return new FriendLeagueDto(
                    league.week().monday(),
                    league.week().sunday(),
                    league.entries().stream().map(FriendLeagueEntryDto::from).toList());
        }
    }

    @Schema(name = "FriendLeagueEntry")
    public record FriendLeagueEntryDto(
            int rank,

            String displayName,

            @Schema(description = "Vrai pour l'utilisateur connecté")
            boolean me,

            @Schema(description = "L'amitié avec ce joueur ; absente pour l'utilisateur lui-même", nullable = true)
            @Nullable
            UUID friendshipId,

            @Schema(description = "Du lundi au dimanche : vrai pour chaque jour tenu, dans le fuseau du joueur")
            List<Boolean> week,

            @Schema(description = "Les jours tenus de la semaine, de 0 à 7 : le seul critère du classement")
            int heldDays) {

        static FriendLeagueEntryDto from(LeagueEntry entry) {
            return new FriendLeagueEntryDto(
                    entry.rank(),
                    entry.displayName(),
                    entry.me(),
                    entry.friendshipId(),
                    entry.week(),
                    entry.heldDays());
        }
    }

    @Schema(name = "AcceptedFriend")
    public record AcceptedFriendDto(
            UUID friendshipId,

            @Schema(description = "Le nom affiché du nouvel ami")
            String displayName,

            Instant since,

            @Schema(description = "Faux s'ils étaient déjà amis")
            boolean created) {

        static AcceptedFriendDto from(Accepted accepted) {
            return new AcceptedFriendDto(
                    accepted.friendship().id(),
                    accepted.friendName(),
                    accepted.friendship().since(),
                    accepted.created());
        }
    }
}
