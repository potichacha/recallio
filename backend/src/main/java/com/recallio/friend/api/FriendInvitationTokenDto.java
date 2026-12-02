package com.recallio.friend.api;

import com.recallio.friend.domain.FriendInvitationToken;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** Le jeton d'un lien d'invitation, dans le corps d'une requête (ADR 0081). */
@Schema(name = "FriendInvitationToken")
public record FriendInvitationTokenDto(
        @Schema(description = "Le jeton du lien d'invitation, tel qu'il a été reçu")
        @NotBlank
        @Size(max = FriendInvitationToken.MAX_INPUT_LENGTH)
        String token) {

    /** Le jeton ne s'écrit ni dans un message d'erreur ni dans un log. */
    @Override
    public String toString() {
        return "FriendInvitationTokenDto[***]";
    }
}
