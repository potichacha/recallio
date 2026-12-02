package com.recallio.friend.api;

import com.recallio.friend.application.DuoQuestService;
import com.recallio.friend.application.DuoQuestService.Board;
import com.recallio.friend.application.DuoQuestService.QuestView;
import com.recallio.friend.domain.DuoQuest;
import com.recallio.friend.domain.DuoQuestKind;
import com.recallio.friend.domain.DuoQuestStatus;
import com.recallio.platform.api.ProblemDetail;
import com.recallio.user.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.ws.rs.Consumes;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.POST;
import jakarta.ws.rs.PUT;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import java.time.LocalDate;
import java.util.Arrays;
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
 * La quête à deux (ADR 0081) : un objectif de la semaine que deux amis atteignent ensemble. L'un la propose, l'autre
 * l'accepte ; un compte n'en a qu'une par semaine.
 */
@Path("/api/v1/me/duo-quests")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Amis")
@SecurityRequirement(name = "SecurityScheme")
public class DuoQuestsResource {

    private final DuoQuestService quests;
    private final CurrentUser currentUser;

    public DuoQuestsResource(DuoQuestService quests, CurrentUser currentUser) {
        this.quests = quests;
        this.currentUser = currentUser;
    }

    @GET
    @Operation(
            operationId = "getMyDuoQuests",
            summary = "La quête à deux de la semaine, celles que les amis proposent, et ce qu'on peut proposer")
    @APIResponse(responseCode = "200", description = "Sa quête, absente s'il n'en a pas, et les propositions reçues")
    public DuoQuestBoardDto getMyDuoQuests() {
        return DuoQuestBoardDto.from(quests.board(currentUser.get()));
    }

    @POST
    @Consumes(MediaType.APPLICATION_JSON)
    @Operation(
            operationId = "proposeDuoQuest",
            summary = "Propose une quête à un ami, pour la semaine en cours de l'utilisateur")
    @APIResponse(
            responseCode = "201",
            description = "La quête est proposée : elle attend l'accord de l'ami",
            content = @Content(schema = @Schema(implementation = DuoQuestDto.class)))
    @APIResponse(
            responseCode = "404",
            description = "Amitié inconnue, ou qui n'est pas l'une des siennes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "L'utilisateur a déjà une quête à deux cette semaine",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public Response proposeDuoQuest(@Valid @NotNull DuoQuestProposalDto request) {
        QuestView quest = quests.propose(currentUser.get(), request.friendshipId(), request.kind());
        return Response.status(Response.Status.CREATED)
                .entity(DuoQuestDto.from(quest))
                .build();
    }

    @PUT
    @Path("/{questId}/acceptance")
    @Operation(
            operationId = "acceptDuoQuest",
            summary = "Accepte une quête proposée par un ami ; sans effet si elle l'est déjà")
    @APIResponse(
            responseCode = "200",
            description = "La quête est en cours, ou déjà terminée si l'objectif est atteint")
    @APIResponse(
            responseCode = "404",
            description = "Quête inconnue, ou qui n'a pas été proposée à l'utilisateur",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "Sa semaine est finie, ou l'utilisateur a déjà une autre quête à deux cette semaine-là",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public DuoQuestDto acceptDuoQuest(@PathParam("questId") UUID questId) {
        return DuoQuestDto.from(quests.accept(currentUser.get(), questId));
    }

    @DELETE
    @Path("/{questId}")
    @Operation(
            operationId = "withdrawDuoQuest",
            summary = "Annule sa proposition, refuse celle d'un ami, ou abandonne la quête en cours")
    @APIResponse(responseCode = "204", description = "La quête est retirée pour les deux")
    @APIResponse(
            responseCode = "404",
            description = "Quête inconnue, ou qui n'est pas l'une des siennes",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    @APIResponse(
            responseCode = "409",
            description = "La quête est terminée",
            content =
                    @Content(
                            mediaType = ProblemDetail.MEDIA_TYPE,
                            schema = @Schema(implementation = ProblemDetail.class)))
    public void withdrawDuoQuest(@PathParam("questId") UUID questId) {
        quests.withdraw(currentUser.get(), questId);
    }

    @Schema(name = "DuoQuestProposal")
    public record DuoQuestProposalDto(
            @Schema(description = "L'amitié avec l'ami à qui la quête est proposée") @NotNull
            UUID friendshipId,

            @NotNull DuoQuestKind kind) {}

    @Schema(name = "DuoQuestBoard")
    public record DuoQuestBoardDto(
            @Schema(description = "Lundi de la semaine en cours, dans le fuseau de l'utilisateur")
            LocalDate weekStart,

            @Schema(description = "Dimanche de la semaine") LocalDate weekEnd,

            @Schema(
                    description = "Sa quête de la semaine : proposée par lui, en cours ou terminée ; absente s'il n'en"
                            + " a pas",
                    nullable = true)
            @Nullable
            DuoQuestDto quest,

            @Schema(description = "Les quêtes que ses amis lui proposent, la plus ancienne d'abord")
            List<DuoQuestDto> proposals,

            @Schema(description = "Ce qu'une quête à deux peut demander")
            List<DuoQuestKindDto> kinds) {

        static DuoQuestBoardDto from(Board board) {
            return new DuoQuestBoardDto(
                    board.week().monday(),
                    board.week().sunday(),
                    board.quest() == null ? null : DuoQuestDto.from(board.quest()),
                    board.proposals().stream().map(DuoQuestDto::from).toList(),
                    Arrays.stream(DuoQuestKind.values())
                            .map(DuoQuestKindDto::from)
                            .toList());
        }
    }

    @Schema(name = "DuoQuestKindInfo")
    public record DuoQuestKindDto(
            DuoQuestKind kind,

            @Schema(description = "Ce que les deux amis doivent atteindre ensemble dans la semaine")
            int target,

            @Schema(description = "L'XP qu'elle rapporte à chacun, une fois terminée")
            int xp) {

        static DuoQuestKindDto from(DuoQuestKind kind) {
            return new DuoQuestKindDto(kind, kind.target(), kind.xp());
        }
    }

    @Schema(name = "DuoQuest")
    public record DuoQuestDto(
            UUID id,

            @Schema(description = "L'amitié avec l'autre joueur")
            UUID friendshipId,

            @Schema(description = "Le nom affiché de l'autre joueur")
            String friendName,

            DuoQuestKind kind,

            DuoQuestStatus status,

            @Schema(description = "Vrai si c'est l'utilisateur qui l'a proposée")
            boolean proposedByMe,

            @Schema(description = "Ce que les deux amis doivent atteindre ensemble")
            int target,

            @Schema(description = "L'XP qu'elle rapporte à chacun, une fois terminée")
            int xp,

            @Schema(
                    description = "Les deux parts additionnées, plafonnées à l'objectif ; absente tant que la quête"
                            + " n'est pas acceptée",
                    nullable = true)
            @Nullable
            Integer progress,

            @Schema(
                    description = "La part de l'utilisateur ; absente tant que la quête n'est pas acceptée",
                    nullable = true)
            @Nullable
            Integer myPart,

            @Schema(description = "La part de son ami ; absente tant que la quête n'est pas acceptée", nullable = true)
            @Nullable
            Integer friendPart,

            @Schema(description = "Lundi de la semaine de la quête")
            LocalDate weekStart,

            @Schema(description = "Dimanche de la semaine de la quête")
            LocalDate weekEnd,

            @Schema(
                    description =
                            "Les jours qu'il reste à l'utilisateur, aujourd'hui compris ; 0 une fois la semaine finie")
            int daysLeft) {

        static DuoQuestDto from(QuestView view) {
            DuoQuest quest = view.quest();
            DuoQuest.Progress progress = view.progress();
            return new DuoQuestDto(
                    quest.id(),
                    quest.friendshipId(),
                    view.friendName(),
                    quest.kind(),
                    quest.status(),
                    view.proposedByMe(),
                    quest.kind().target(),
                    quest.kind().xp(),
                    progress == null ? null : progress.total(),
                    progress == null ? null : progress.mine(),
                    progress == null ? null : progress.friends(),
                    quest.weekStart(),
                    quest.week().sunday(),
                    view.daysLeft());
        }
    }
}
