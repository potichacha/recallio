package com.recallio.ranked.api;

import com.recallio.content.SubjectDirectory;
import com.recallio.ranked.api.RankedDtos.LadderDto;
import com.recallio.ranked.application.LadderService;
import com.recallio.user.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.DefaultValue;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;

/**
 * L'échelle d'un sujet (ADR 0083) : ses joueurs classés de la saison, les meilleurs d'abord. Elle demande un compte :
 * elle montre des noms, et la place de celui qui la lit.
 */
@Path("/api/v1/ranked/ladders")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Classé")
@SecurityRequirement(name = "SecurityScheme")
public class LaddersResource {

    static final int MAX_SLUG_LENGTH = 100;
    static final int MAX_PAGE = LadderService.MAX_DEPTH - 1;

    private final LadderService ladders;
    private final SubjectDirectory subjects;
    private final CurrentUser currentUser;

    public LaddersResource(LadderService ladders, SubjectDirectory subjects, CurrentUser currentUser) {
        this.ladders = ladders;
        this.subjects = subjects;
        this.currentUser = currentUser;
    }

    @GET
    @Path("/{subject}")
    @Operation(
            operationId = "getRankedLadder",
            summary = "L'échelle d'un sujet pour la saison en cours : seuls les profils publics y ont leur nom ; la"
                    + " place de l'utilisateur y figure toujours")
    @APIResponse(responseCode = "200", description = "Une page de l'échelle, et la place de l'utilisateur")
    @APIResponse(responseCode = "404", description = "Sujet inconnu ou non publié")
    public LadderDto getRankedLadder(
            @PathParam("subject") @Size(max = MAX_SLUG_LENGTH) String subject,
            @QueryParam("page") @DefaultValue("0") @Min(0) @Max(MAX_PAGE) int page,
            @QueryParam("size") @DefaultValue("20") @Min(1) @Max(LadderService.MAX_PAGE_SIZE) int size) {
        return LadderDto.from(
                ladders.page(currentUser.get(), subject, page, size), subjects.publishedTitles(), page, size);
    }
}
