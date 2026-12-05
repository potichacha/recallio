package com.recallio.ranked.api;

import com.recallio.content.SubjectDirectory;
import com.recallio.ranked.api.RankedDtos.DuelSummaryDto;
import com.recallio.ranked.api.RankedDtos.OverviewDto;
import com.recallio.ranked.application.RankedViews;
import com.recallio.user.CurrentUser;
import io.quarkus.security.Authenticated;
import jakarta.validation.constraints.Size;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.core.MediaType;
import java.util.List;
import java.util.Optional;
import org.eclipse.microprofile.openapi.annotations.Operation;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.eclipse.microprofile.openapi.annotations.responses.APIResponse;
import org.eclipse.microprofile.openapi.annotations.security.SecurityRequirement;
import org.eclipse.microprofile.openapi.annotations.tags.Tag;
import org.jspecify.annotations.Nullable;

/**
 * Le classé de l'utilisateur connecté (ADR 0046, 0083) : son rang et ses points de ligue par sujet, ses insignes, ses
 * derniers duels.
 */
@Path("/api/v1/me/ranked")
@Authenticated
@Produces(MediaType.APPLICATION_JSON)
@Tag(name = "Classé")
@SecurityRequirement(name = "SecurityScheme")
public class MyRankedResource {

    static final int MAX_SLUG_LENGTH = 100;

    private final RankedViews views;
    private final SubjectDirectory subjects;
    private final CurrentUser currentUser;

    public MyRankedResource(RankedViews views, SubjectDirectory subjects, CurrentUser currentUser) {
        this.views = views;
        this.subjects = subjects;
        this.currentUser = currentUser;
    }

    @GET
    @Operation(
            operationId = "getMyRanked",
            summary = "Le rang et les points de ligue de chaque sujet suivi, le placement et les insignes")
    @APIResponse(responseCode = "200", description = "La saison en cours, sujet par sujet")
    public OverviewDto getMyRanked() {
        return OverviewDto.from(views.overview(currentUser.get()), subjects.publishedTitles());
    }

    @GET
    @Path("/duels")
    @Operation(
            operationId = "listMyDuels",
            summary = "Les derniers duels, les plus récents d'abord, avec leur variation de points de ligue")
    @APIResponse(responseCode = "200", description = "Les duels, réglés ou non")
    public List<DuelSummaryDto> listMyDuels(
            @Parameter(description = "Pour ne garder que les duels d'un sujet")
                    @QueryParam("subject")
                    @Size(max = MAX_SLUG_LENGTH)
                    @Nullable
                    String subject) {
        return views.recent(currentUser.get(), Optional.ofNullable(subject)).stream()
                .map(DuelSummaryDto::from)
                .toList();
    }
}
