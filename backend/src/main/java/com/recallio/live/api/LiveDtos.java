package com.recallio.live.api;

import com.fasterxml.jackson.annotation.JsonUnwrapped;
import com.recallio.content.CardChoice;
import com.recallio.live.application.CodeGameService.Lookup;
import com.recallio.live.application.GuestPlayService.GuestSeat;
import com.recallio.live.domain.CodeGameSettings;
import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.LiveGame.PlayerView;
import com.recallio.live.domain.LiveGame.Round;
import com.recallio.live.domain.LiveGame.Snapshot;
import com.recallio.live.domain.LiveGame.Standing;
import com.recallio.live.domain.LiveGameResult;
import com.recallio.live.domain.LiveGameStatus;
import com.recallio.live.domain.PlayerColor;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

/** Contrat JSON du mode live, en REST comme sur le WebSocket (ADR 0021, 0022, 0080 et 0082). */
final class LiveDtos {

    /** Un pseudo tient sur une ligne du classement. */
    static final int MAX_DISPLAY_NAME = 30;

    /** Large : la saisie d'un code peut porter des espaces ou un tiret (« 483 921 »). */
    static final int MAX_CODE_INPUT = 16;

    /** Un slug de sujet est court ; au-delà, ce n'en est pas un. */
    static final int MAX_SLUG = 64;

    private LiveDtos() {}

    @Schema(name = "OpenLiveGameRequest")
    record OpenLiveGameRequest(
            @Schema(description = "Slug d'un des sujets du groupe") @NotBlank
            String subject) {}

    /**
     * Les réglages d'une partie à code, à sa création ou quand l'hôte les change. Un réglage absent prend sa valeur par
     * défaut.
     */
    @Schema(name = "CodeGameSettingsRequest")
    record CodeGameSettingsRequest(
            @Schema(description = "Slugs des sujets de la partie : de 1 à 5, publiés")
            @NotEmpty
            @Size(max = CodeGameSettings.MAX_SUBJECTS)
            List<@NotBlank @Size(max = MAX_SLUG) String> subjects,

            @Schema(description = "Nombre de questions, de 5 à 20 ; 10 par défaut", nullable = true)
            @Nullable
            @Min(CodeGameSettings.MIN_QUESTIONS)
            @Max(CodeGameSettings.MAX_QUESTIONS)
            Integer questionCount,

            @Schema(description = "Secondes pour répondre à une question, de 10 à 60 ; 20 par défaut", nullable = true)
            @Nullable
            @Min(CodeGameSettings.MIN_QUESTION_SECONDS)
            @Max(CodeGameSettings.MAX_QUESTION_SECONDS)
            Integer questionSeconds,

            @Schema(
                    description = "Vrai si l'hôte joue ; faux s'il présente la partie sur un écran, sans répondre. Vrai"
                            + " par défaut",
                    nullable = true)
            @Nullable
            Boolean hostPlays,

            @Schema(
                    description = "Vrai si la partie se rejoint aussi sans compte, avec un pseudo ; faux si elle est"
                            + " réservée aux comptes. Vrai par défaut",
                    nullable = true)
            @Nullable
            Boolean guestsAllowed) {

        CodeGameSettings toSettings() {
            return new CodeGameSettings(
                    subjects,
                    questionCount == null ? CodeGameSettings.DEFAULT_QUESTIONS : questionCount,
                    questionSeconds == null ? CodeGameSettings.DEFAULT_QUESTION_SECONDS : questionSeconds,
                    hostPlays == null ? CodeGameSettings.DEFAULT_HOST_PLAYS : hostPlays,
                    guestsAllowed == null ? CodeGameSettings.DEFAULT_GUESTS_ALLOWED : guestsAllowed);
        }
    }

    @Schema(name = "OpenCodeGameRequest")
    record OpenCodeGameRequest(
            @NotNull @Valid CodeGameSettingsRequest settings,

            @Schema(description = "Le pseudo de l'hôte dans la partie ; absent : le nom de son profil", nullable = true)
            @Nullable
            @Size(max = MAX_DISPLAY_NAME)
            String displayName,

            @Schema(description = "La couleur de sa pastille ; VIOLET par défaut", nullable = true) @Nullable
            PlayerColor color) {}

    @Schema(name = "LookUpCodeGameRequest")
    record LookUpCodeGameRequest(
            @Schema(description = "Le code à six chiffres ; les espaces et les tirets ne comptent pas")
            @NotBlank
            @Size(max = MAX_CODE_INPUT)
            String code) {}

    @Schema(name = "JoinCodeGameRequest")
    record JoinCodeGameRequest(
            @Schema(description = "Le code à six chiffres ; les espaces et les tirets ne comptent pas")
            @NotBlank
            @Size(max = MAX_CODE_INPUT)
            String code,

            @Schema(
                    description = "Le pseudo du joueur dans la partie. Avec un compte, absent : le nom de son profil."
                            + " Sans compte, obligatoire : des lettres et des chiffres, rendu unique dans la partie",
                    nullable = true)
            @Nullable
            @Size(max = MAX_DISPLAY_NAME)
            String displayName,

            @Schema(description = "La couleur de sa pastille ; VIOLET par défaut", nullable = true) @Nullable
            PlayerColor color) {}

    /**
     * La partie que l'on vient de rejoindre par son code, et qui l'on y est. Les champs de la partie sont à plat, comme
     * dans {@link LiveGameDto} ; le jeton d'un invité ne figure qu'ici, dans la réponse à celui qui rejoint, jamais dans
     * l'état diffusé à tous.
     */
    @Schema(name = "JoinedCodeGame")
    record JoinedCodeGameDto(
            @JsonUnwrapped LiveGameDto game,

            @Schema(
                    description =
                            "L'identifiant du joueur dans la partie : sa ligne parmi les joueurs et au classement")
            UUID playerId,

            @Schema(
                    description = "Le jeton d'un invité, rendu une seule fois à qui rejoint sans compte : à renvoyer"
                            + " dans l'en-tête X-Guest-Token. Il ne vaut que pour cette partie. Absent avec un compte",
                    nullable = true)
            @Nullable
            String guestToken) {

        static JoinedCodeGameDto account(Snapshot game, UUID userId, Instant now) {
            return new JoinedCodeGameDto(LiveGameDto.from(game, now), userId, null);
        }

        static JoinedCodeGameDto guest(GuestSeat seat, Instant now) {
            return new JoinedCodeGameDto(
                    LiveGameDto.from(seat.game(), now),
                    seat.guest().id(),
                    seat.token().value());
        }
    }

    /** Ce que le code désigne, avant de rejoindre : « Partie de Lina · Java et Kubernetes · 3 joueurs ». */
    @Schema(name = "CodeGameLookup")
    record CodeGameLookupDto(
            @Schema(description = "Le pseudo de l'hôte") String hostName,

            @Schema(description = "Slugs des sujets de la partie")
            List<String> subjects,

            @Schema(description = "Joueurs présents dans la salle d'attente")
            int playerCount) {
        static CodeGameLookupDto from(Lookup lookup) {
            return new CodeGameLookupDto(lookup.hostName(), lookup.subjectSlugs(), lookup.playerCount());
        }
    }

    @Schema(name = "AnswerLiveQuestionRequest")
    record AnswerLiveQuestionRequest(
            @Schema(description = "Position de la question, à partir de 0") @PositiveOrZero
            int question,

            @Schema(description = "Positions des choix cochés, à partir de 0")
            @NotNull
            @Size(max = CardChoice.MAX_PER_CARD)
            List<@NotNull @PositiveOrZero Integer> selectedChoices) {}

    /** @param now l'instant d'envoi, pour le temps restant : le client ne se fie jamais à sa propre horloge */
    @Schema(name = "LiveGame")
    record LiveGameDto(
            UUID id,

            @Schema(description = "Le groupe de la partie ; absent pour une partie à code", nullable = true) @Nullable
            UUID groupId,

            @Schema(description = "Slug du sujet de la partie, ou du premier si elle en mêle plusieurs")
            String subject,

            @Schema(description = "Slugs de tous les sujets de la partie")
            List<String> subjects,

            UUID hostId,
            Instant createdAt,
            LiveGameStatus status,

            @Schema(
                    description = "Le code à six chiffres d'une partie à code, tant qu'il vaut : en salle d'attente."
                            + " Absent pour une partie de groupe, et dès que la partie a démarré",
                    nullable = true)
            @Nullable
            String code,

            @Schema(
                    description = "Les réglages d'une partie à code ; absents pour une partie de groupe",
                    nullable = true)
            @Nullable
            CodeGameSettingsDto settings,

            @Schema(description = "Les joueurs connectés, dans l'ordre d'arrivée ; un hôte qui présente n'en est pas")
            List<LivePlayerDto> players,

            @Schema(
                    description = "La question en cours, ou la dernière posée ; absente en salle d'attente",
                    nullable = true)
            @Nullable
            LiveRoundDto round,

            @Schema(description = "Le classement, sur les questions déjà corrigées ; ex æquo au même rang")
            List<LiveStandingDto> standings,

            @Schema(
                    description = "La partie ouverte par l'hôte pour rejouer avec les mêmes joueurs, une fois celle-ci"
                            + " finie : chacun y a déjà sa place",
                    nullable = true)
            @Nullable
            UUID rematchGameId) {
        static LiveGameDto from(Snapshot game, Instant now) {
            Round round = game.round();
            GameCode code = game.code();
            CodeGameSettings settings = game.settings();
            return new LiveGameDto(
                    game.id(),
                    game.groupId(),
                    game.subjectSlug(),
                    game.subjectSlugs(),
                    game.hostId(),
                    game.createdAt(),
                    game.status(),
                    code == null ? null : code.value(),
                    settings == null ? null : CodeGameSettingsDto.from(settings),
                    game.players().stream().map(LivePlayerDto::from).toList(),
                    round == null ? null : LiveRoundDto.from(round, game.status(), now),
                    game.standings().stream().map(LiveStandingDto::from).toList(),
                    game.rematchGameId());
        }
    }

    @Schema(name = "CodeGameSettings")
    record CodeGameSettingsDto(
            int questionCount,

            @Schema(description = "Secondes pour répondre à une question")
            int questionSeconds,

            @Schema(description = "Vrai si l'hôte joue ; faux s'il présente la partie sans répondre")
            boolean hostPlays,

            @Schema(description = "Vrai si la partie se rejoint aussi sans compte")
            boolean guestsAllowed) {
        static CodeGameSettingsDto from(CodeGameSettings settings) {
            return new CodeGameSettingsDto(
                    settings.questionCount(),
                    settings.questionSeconds(),
                    settings.hostPlays(),
                    settings.guestsAllowed());
        }
    }

    @Schema(name = "LiveStanding")
    record LiveStandingDto(
            int rank,
            UUID userId,
            String displayName,
            PlayerColor color,
            int score,
            int correctCount,

            @Schema(description = "Points gagnés à la dernière question corrigée")
            int lastPoints,

            @Schema(description = "La part de la rapidité dans ces points ; le reste est la réponse juste")
            int lastSpeedPoints,

            @Schema(
                    description = "Le temps mis à répondre à la dernière question corrigée ; absent sans réponse",
                    nullable = true)
            @Nullable
            Long lastAnswerMs,

            @Schema(
                    description = "Sa place avant la dernière question corrigée, pour dire s'il monte ou descend ;"
                            + " absente avant la deuxième correction, et dans un résultat conservé",
                    nullable = true)
            @Nullable
            Integer previousRank,

            @Schema(
                    description = "Son temps moyen par réponse donnée ; absent s'il n'a répondu à rien, et dans un"
                            + " résultat conservé",
                    nullable = true)
            @Nullable
            Long averageAnswerMs,

            @Schema(description = "Vrai pour un invité, qui joue sans compte : userId ne désigne alors que sa place")
            boolean guest) {
        static LiveStandingDto from(Standing standing) {
            return new LiveStandingDto(
                    standing.rank(),
                    standing.userId(),
                    standing.displayName(),
                    standing.color(),
                    standing.score(),
                    standing.correctCount(),
                    standing.lastPoints(),
                    standing.lastSpeedPoints(),
                    standing.lastAnswerMs(),
                    standing.previousRank(),
                    standing.averageAnswerMs(),
                    standing.guest());
        }
    }

    @Schema(name = "LiveGameResult")
    record LiveGameResultDto(
            UUID gameId,
            String subject,

            @Schema(description = "Slugs de tous les sujets de la partie")
            List<String> subjects,

            Instant startedAt,
            Instant finishedAt,
            int questionCount,
            @Schema(description = "Le classement final") List<LiveStandingDto> standings) {
        static LiveGameResultDto from(LiveGameResult result) {
            return new LiveGameResultDto(
                    result.gameId(),
                    result.subjectSlug(),
                    result.subjectSlugs(),
                    result.startedAt(),
                    result.finishedAt(),
                    result.questionCount(),
                    result.standings().stream().map(LiveStandingDto::from).toList());
        }
    }

    @Schema(name = "LivePlayer")
    record LivePlayerDto(
            UUID userId,
            String displayName,
            PlayerColor color,
            boolean host,

            @Schema(description = "A répondu à la question en cours")
            boolean answered,

            @Schema(description = "Vrai pour un invité, qui joue sans compte : userId ne désigne alors que sa place")
            boolean guest) {
        static LivePlayerDto from(PlayerView player) {
            return new LivePlayerDto(
                    player.userId(),
                    player.displayName(),
                    player.color(),
                    player.host(),
                    player.answered(),
                    player.guest());
        }
    }

    /** Une question vue par les joueurs : ses bonnes réponses n'apparaissent qu'à la correction. */
    @Schema(name = "LiveRound")
    record LiveRoundDto(
            @Schema(description = "Position de la question, à partir de 0")
            int index,

            int total,

            @Schema(description = "Slug du sujet de la question ; absent s'il n'est pas connu", nullable = true)
            @Nullable
            String subject,

            @Schema(description = "Le thème de la question dans ce sujet (« Collections »)", nullable = true) @Nullable
            String topic,

            @Schema(description = "En Markdown") String prompt,

            @Schema(description = "En Markdown, sans dire lesquels sont justes")
            List<String> choices,

            boolean multipleAnswers,

            @Schema(description = "Temps restant avant la fin du chrono, ou de la correction")
            long remainingMs,

            int answeredCount,

            @Schema(description = "La correction, une fois la question close", nullable = true) @Nullable
            LiveRevealDto reveal) {
        static LiveRoundDto from(Round round, LiveGameStatus status, Instant now) {
            var question = round.question();
            Instant endsAt = round.endsAt();
            long remaining = endsAt == null
                    ? 0
                    : Math.max(0, Duration.between(now, endsAt).toMillis());
            boolean revealed = status == LiveGameStatus.REVEAL || status == LiveGameStatus.FINISHED;
            return new LiveRoundDto(
                    round.index(),
                    round.total(),
                    question.subjectSlug(),
                    question.topic(),
                    question.prompt(),
                    question.choices(),
                    question.multipleAnswers(),
                    remaining,
                    round.answeredCount(),
                    revealed
                            ? new LiveRevealDto(
                                    question.correctChoices().stream().sorted().toList(),
                                    question.explanation(),
                                    round.correctCount(),
                                    round.choiceCounts())
                            : null);
        }
    }

    @Schema(name = "LiveReveal")
    record LiveRevealDto(
            List<Integer> correctChoices,
            @Schema(description = "En Markdown") String explanation,
            @Schema(description = "Joueurs qui ont trouvé") int correctCount,

            @Schema(
                    description =
                            "Pour chaque choix, dans l'ordre, les joueurs qui l'ont coché : pour l'écran de l'hôte")
            List<Integer> choiceCounts) {}

    /**
     * Un message du serveur sur le WebSocket. {@code type} dit comment le lire ; aujourd'hui, l'état de la partie
     * ({@code game}), à chaque changement.
     */
    record LiveEventDto(String type, LiveGameDto game) {
        static final String GAME = "game";

        static LiveEventDto game(Snapshot game, Instant now) {
            return new LiveEventDto(GAME, LiveGameDto.from(game, now));
        }
    }
}
