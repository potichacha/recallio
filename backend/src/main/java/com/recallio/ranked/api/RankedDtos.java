package com.recallio.ranked.api;

import com.recallio.content.CardChoice;
import com.recallio.content.CardDirectory.CardSnapshot;
import com.recallio.content.CardType;
import com.recallio.ranked.application.DuelService.Answered;
import com.recallio.ranked.application.DuelService.Turn;
import com.recallio.ranked.application.LadderService.Ladder;
import com.recallio.ranked.application.LadderService.Mine;
import com.recallio.ranked.application.LadderService.Row;
import com.recallio.ranked.application.RankedViews.DuelView;
import com.recallio.ranked.application.RankedViews.Overview;
import com.recallio.ranked.application.RankedViews.Result;
import com.recallio.ranked.domain.Duel;
import com.recallio.ranked.domain.Duel.DuelPlayer;
import com.recallio.ranked.domain.Duel.Mode;
import com.recallio.ranked.domain.Duel.Status;
import com.recallio.ranked.domain.DuelGrading.BlankResult;
import com.recallio.ranked.domain.League;
import com.recallio.ranked.domain.LeagueChange;
import com.recallio.ranked.domain.LeagueChange.Movement;
import com.recallio.ranked.domain.LeagueChange.Position;
import com.recallio.ranked.domain.Rank;
import com.recallio.ranked.domain.Rank.Tier;
import com.recallio.ranked.domain.RankedRepositories.Badge;
import com.recallio.ranked.domain.Standing;
import com.recallio.ranked.domain.glicko.Glicko2.Game;
import com.recallio.user.PublicProfiles.PublicIdentity;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.eclipse.microprofile.openapi.annotations.media.Schema;
import org.jspecify.annotations.Nullable;

/** Les DTO du classé (ADR 0046, 0083) : des rangs et des points de ligue, jamais de cote. */
final class RankedDtos {

    private RankedDtos() {}

    enum Outcome {
        WIN,
        LOSS,
        DRAW;

        static Outcome of(double score) {
            if (score == Game.WIN) {
                return WIN;
            }
            return score == Game.LOSS ? LOSS : DRAW;
        }
    }

    @Schema(name = "Rank", description = "Un rang ; la division va de 4 (la plus basse) à 1, 0 pour Maître")
    record RankDto(Tier tier, int division) {

        static @Nullable RankDto from(@Nullable Rank rank) {
            return rank == null ? null : new RankDto(rank.tier(), rank.division());
        }
    }

    /** Ce qu'un duel change au rang : le miroir de {@link Movement}, nommé pour l'API. */
    @Schema(name = "LeagueMovement")
    enum LeagueMovement {
        PLACEMENT,
        PLACED,
        NONE,
        PROMOTION,
        DEMOTION;

        static LeagueMovement of(Movement movement) {
            return switch (movement) {
                case PLACEMENT -> PLACEMENT;
                case PLACED -> PLACED;
                case NONE -> NONE;
                case PROMOTION -> PROMOTION;
                case DEMOTION -> DEMOTION;
            };
        }
    }

    @Schema(name = "RankedOverview")
    record OverviewDto(
            @Schema(description = "La saison en cours, par exemple 2026-T4")
            String season,

            @Schema(description = "Le jour où elle se termine")
            LocalDate seasonEndsOn,

            List<SubjectRankDto> subjects,

            @Schema(description = "Le meilleur rang de chaque saison finie")
            List<BadgeDto> badges) {

        static OverviewDto from(Overview overview, Map<String, String> titles) {
            return new OverviewDto(
                    overview.season().id(),
                    overview.season().endsOn(),
                    overview.standings().stream()
                            .map(standing -> SubjectRankDto.from(
                                    standing, titles, overview.liveWaiting().getOrDefault(standing.subjectSlug(), 0)))
                            .toList(),
                    overview.badges().stream()
                            .map(badge -> BadgeDto.from(badge, titles))
                            .toList());
        }
    }

    @Schema(name = "SubjectRank")
    record SubjectRankDto(
            String subject,
            String title,

            @Schema(description = "Vrai pendant les matchs de placement : le rang reste caché")
            boolean placing,

            @Schema(description = "Les duels joués cette saison")
            int seasonDuels,

            @Schema(description = "Les duels de placement d'une saison")
            int placementDuels,

            @Schema(description = "Absent pendant le placement") @Nullable
            RankDto rank,

            @Schema(
                    description = "Les points de ligue dans ce rang : de 0 à 99, sans plafond en Maître ; absents"
                            + " pendant le placement")
            @Nullable
            Integer points,

            @Schema(description = "Les points qui manquent pour monter ; absents pendant le placement et en Maître")
            @Nullable
            Integer pointsToPromotion,

            @Schema(description = "Le rang du dessus ; absent pendant le placement et en Maître") @Nullable
            RankDto nextRank,

            @Schema(description = "Les duels à venir pendant lesquels une défaite ne fait pas redescendre")
            int shieldDuels,

            @Schema(description = "Le meilleur rang de la saison ; absent pendant le placement") @Nullable
            RankDto peakRank,

            @Schema(description = "Les autres joueurs qui attendent un duel en direct dans ce sujet")
            int liveWaiting,

            int wins,
            int losses,
            int draws) {

        static SubjectRankDto from(Standing standing, Map<String, String> titles, int liveWaiting) {
            League league = standing.league();
            return new SubjectRankDto(
                    standing.subjectSlug(),
                    titles.getOrDefault(standing.subjectSlug(), standing.subjectSlug()),
                    standing.isPlacing(),
                    standing.seasonDuels(),
                    Standing.PLACEMENT_DUELS,
                    RankDto.from(standing.rank().orElse(null)),
                    league == null ? null : league.points(),
                    league == null ? null : league.pointsToPromotion().orElse(null),
                    league == null ? null : RankDto.from(league.nextRank().orElse(null)),
                    league == null ? 0 : league.shieldDuels(),
                    RankDto.from(standing.peakRank()),
                    liveWaiting,
                    standing.wins(),
                    standing.losses(),
                    standing.draws());
        }
    }

    @Schema(name = "SeasonBadge")
    record BadgeDto(String subject, String title, String season, Tier tier) {

        static BadgeDto from(Badge badge, Map<String, String> titles) {
            return new BadgeDto(
                    badge.subjectSlug(),
                    titles.getOrDefault(badge.subjectSlug(), badge.subjectSlug()),
                    badge.season().id(),
                    badge.tier());
        }
    }

    @Schema(name = "Duel")
    record DuelDto(
            UUID id,
            String subject,
            Mode mode,
            Status status,
            int questionCount,

            @Schema(
                    description =
                            "Ouvert, le duel attend un adversaire jusque-là ; complet, chacun doit avoir fini avant")
            Instant expiresAt,

            DuelSideDto me,

            @Schema(description = "Absent tant que personne n'a rejoint le duel") @Nullable
            OpponentDto opponent,

            @Schema(description = "Absent tant que le duel n'est pas réglé") @Nullable
            DuelResultDto result) {

        static DuelDto from(DuelView view) {
            Duel duel = view.duel();
            DuelPlayer opponent = view.opponent();
            Result result = view.result();
            return new DuelDto(
                    duel.id(),
                    duel.subjectSlug(),
                    duel.mode(),
                    duel.status(),
                    duel.cardIds().size(),
                    duel.expiresAt(),
                    DuelSideDto.from(view.me()),
                    opponent == null ? null : OpponentDto.from(opponent, view.opponentName()),
                    result == null ? null : DuelResultDto.from(result));
        }
    }

    @Schema(name = "DuelSide")
    record DuelSideDto(
            @Schema(description = "Les questions répondues, ou dont le temps est passé")
            int answered,

            @Schema(description = "Les bonnes réponses, à temps")
            int correct,

            boolean finished) {

        static DuelSideDto from(DuelPlayer player) {
            int correct = (int)
                    player.answers().stream().filter(Duel.DuelAnswer::correct).count();
            return new DuelSideDto(player.answers().size(), correct, player.hasFinished());
        }
    }

    @Schema(name = "DuelOpponent", description = "L'adversaire : ses bonnes réponses ne se voient qu'au résultat")
    record OpponentDto(@Nullable String displayName, int answered, boolean finished) {

        static OpponentDto from(DuelPlayer player, @Nullable String displayName) {
            return new OpponentDto(displayName, player.answers().size(), player.hasFinished());
        }
    }

    @Schema(
            name = "DuelLeagueChange",
            description = "Ce que le duel a changé aux points de ligue du joueur, tel qu'il a été réglé")
    record LeagueChangeDto(
            LeagueMovement movement,

            @Schema(description = "Absents pendant le placement, et au duel qui le termine") @Nullable
            Integer pointsBefore,

            @Schema(description = "Absents tant que le placement dure") @Nullable
            Integer pointsAfter,

            @Schema(
                    description = "La variation sur l'échelle : le gain d'une victoire, même quand elle fait monter ;"
                            + " −25 pour une rétrogradation ; 0 pendant le placement")
            int pointsDelta,

            @Schema(description = "Les points qui manquent pour monter, après ce duel ; absents en Maître") @Nullable
            Integer pointsToPromotion,

            @Schema(description = "Le rang du dessus, après ce duel ; absent en Maître") @Nullable
            RankDto nextRank,

            @Schema(description = "Les duels encore protégés après celui-ci : 3 juste après une promotion")
            int shieldDuels,

            @Schema(description = "Vrai si ce duel a porté le joueur à son meilleur rang de la saison")
            boolean seasonBest) {

        static @Nullable LeagueChangeDto from(@Nullable LeagueChange change) {
            if (change == null) {
                return null;
            }
            Position before = change.before();
            Position after = change.after();
            League reached = after == null ? null : after.league();
            return new LeagueChangeDto(
                    LeagueMovement.of(change.movement()),
                    before == null ? null : before.points(),
                    after == null ? null : after.points(),
                    change.delta(),
                    reached == null ? null : reached.pointsToPromotion().orElse(null),
                    reached == null ? null : RankDto.from(reached.nextRank().orElse(null)),
                    after == null ? 0 : after.shieldDuels(),
                    change.seasonBest());
        }
    }

    @Schema(name = "DuelResult")
    record DuelResultDto(
            Outcome outcome,
            int myCorrect,
            int opponentCorrect,
            long myTimeMs,
            long opponentTimeMs,

            @Schema(description = "Vrai pendant le placement : les rangs restent cachés")
            boolean placing,

            @Nullable RankDto rankBefore,
            @Nullable RankDto rankAfter,

            @Schema(description = "Vrai si le joueur est monté d'un rang, pas seulement d'une division")
            boolean promoted,

            @Schema(description = "Ses points de ligue ; absents pour un duel réglé avant les points de ligue")
            @Nullable
            LeagueChangeDto league,

            @Schema(description = "Le rang de l'adversaire avant le duel ; absent s'il était en placement") @Nullable
            RankDto opponentRank) {

        static DuelResultDto from(Result result) {
            return new DuelResultDto(
                    Outcome.of(result.score()),
                    result.mine().correct(),
                    result.theirs().correct(),
                    result.mine().timeMs(),
                    result.theirs().timeMs(),
                    result.placing(),
                    RankDto.from(result.before()),
                    RankDto.from(result.after()),
                    result.promoted(),
                    LeagueChangeDto.from(result.league()),
                    RankDto.from(result.opponentRank()));
        }
    }

    @Schema(name = "DuelTurn")
    record TurnDto(
            @Schema(description = "Vrai quand le joueur a joué toutes ses questions")
            boolean finished,

            @Schema(description = "Le rang de la question, à partir de 0 ; absent une fois fini") @Nullable
            Integer position,

            int total,
            @Nullable DuelQuestionDto question,

            @Schema(description = "Le temps qui reste pour répondre, mesuré par le serveur") @Nullable
            Long remainingMs) {

        static TurnDto finished(int total) {
            return new TurnDto(true, null, total, null, null);
        }

        static TurnDto from(Turn turn) {
            return new TurnDto(
                    false,
                    turn.position(),
                    turn.total(),
                    DuelQuestionDto.from(turn.card()),
                    turn.remaining().toMillis());
        }
    }

    @Schema(name = "DuelQuestion")
    record DuelQuestionDto(
            UUID cardId,
            CardType type,

            @Schema(description = "En Markdown ; les trous d'un code à compléter sont des ___")
            String prompt,

            @Schema(description = "Les choix, sans dire lesquels sont justes")
            List<String> choices,

            boolean multipleAnswers,
            int blankCount) {

        static DuelQuestionDto from(CardSnapshot card) {
            return new DuelQuestionDto(
                    card.cardId(),
                    card.type(),
                    card.prompt(),
                    card.choices().stream().map(CardChoice::text).toList(),
                    card.correctChoices().size() > 1,
                    card.blanks().size());
        }
    }

    @Schema(name = "DuelAnswerResult")
    record AnswerResultDto(
            @Schema(description = "Vrai si la réponse compte juste : juste, et à temps")
            boolean correct,

            @Schema(description = "Vrai si elle est arrivée après le temps imparti")
            boolean late,

            List<Integer> correctChoices,
            List<BlankResultDto> blanks,

            @Schema(description = "L'explication, en Markdown")
            String explanation,

            @Schema(description = "Vrai si c'était la dernière question du joueur")
            boolean finished) {

        static AnswerResultDto from(Answered answered) {
            return new AnswerResultDto(
                    answered.counted(),
                    answered.late(),
                    answered.correction().correctChoices().stream().sorted().toList(),
                    answered.correction().blanks().stream()
                            .map(BlankResultDto::from)
                            .toList(),
                    answered.correction().explanation(),
                    answered.finished());
        }
    }

    @Schema(name = "DuelBlankResult")
    record BlankResultDto(String expected, boolean correct) {

        static BlankResultDto from(BlankResult blank) {
            return new BlankResultDto(blank.expected(), blank.correct());
        }
    }

    @Schema(name = "DuelSummary")
    record DuelSummaryDto(
            UUID id,
            String subject,
            Mode mode,
            Status status,
            Instant expiresAt,
            @Nullable String opponentName,

            @Schema(description = "Absent tant que le duel n'est pas réglé") @Nullable
            Outcome outcome,

            boolean myTurnDone,

            @Schema(description = "Le rang de l'adversaire avant le duel ; absent s'il était en placement") @Nullable
            RankDto opponentRank,

            @Schema(description = "Absent tant que le duel n'est pas réglé") @Nullable
            Integer myCorrect,

            @Schema(description = "Absent tant que le duel n'est pas réglé") @Nullable
            Integer opponentCorrect,

            @Schema(
                    description = "La variation des points de ligue ; absente tant que le duel n'est pas réglé,"
                            + " pendant le placement, et pour un duel d'avant les points de ligue")
            @Nullable
            Integer pointsDelta,

            @Schema(
                    description =
                            "Absent tant que le duel n'est pas réglé, et pour un duel d'avant les points de ligue")
            @Nullable
            LeagueMovement movement) {

        static DuelSummaryDto from(DuelView view) {
            Result result = view.result();
            LeagueChange league = result == null ? null : result.league();
            boolean ranked = league != null && league.before() != null;
            return new DuelSummaryDto(
                    view.duel().id(),
                    view.duel().subjectSlug(),
                    view.duel().mode(),
                    view.duel().status(),
                    view.duel().expiresAt(),
                    view.opponentName(),
                    result == null ? null : Outcome.of(result.score()),
                    view.me().hasFinished(),
                    result == null ? null : RankDto.from(result.opponentRank()),
                    result == null ? null : result.mine().correct(),
                    result == null ? null : result.theirs().correct(),
                    league != null && ranked ? league.delta() : null,
                    league == null ? null : LeagueMovement.of(league.movement()));
        }
    }

    @Schema(name = "RankedLadder")
    record LadderDto(
            String subject,
            String title,

            @Schema(description = "La saison en cours, par exemple 2026-T4")
            String season,

            @Schema(description = "Le jour où elle se termine")
            LocalDate seasonEndsOn,

            int page,
            int size,

            @Schema(description = "Les joueurs classés du sujet cette saison ; ceux en placement n'en sont pas")
            int players,

            List<LadderRowDto> rows,

            @Schema(
                    description =
                            "La place de l'utilisateur ; absente s'il est en placement ou n'a pas joué cette saison")
            @Nullable
            LadderMineDto mine,

            @Schema(description = "Vrai si le profil de l'utilisateur est public : son nom figure alors sur sa ligne")
            boolean publicProfile) {

        static LadderDto from(Ladder ladder, Map<String, String> titles, int page, int size) {
            Mine mine = ladder.mine();
            return new LadderDto(
                    ladder.subjectSlug(),
                    titles.getOrDefault(ladder.subjectSlug(), ladder.subjectSlug()),
                    ladder.season().id(),
                    ladder.season().endsOn(),
                    page,
                    size,
                    ladder.players(),
                    ladder.rows().stream().map(LadderRowDto::from).toList(),
                    mine == null ? null : LadderMineDto.from(mine),
                    ladder.publicProfile());
        }
    }

    @Schema(
            name = "RankedLadderRow",
            description = "Une ligne de l'échelle ; sans nom ni adresse si le profil du joueur est privé")
    record LadderRowDto(
            @Schema(description = "La place, à partir de 1") int position,

            RankDto rank,
            int points,

            @Schema(description = "Le nom affiché, pour un profil public seulement") @Nullable
            String displayName,

            @Schema(description = "L'adresse du profil public (/u/<adresse>), pour un profil public seulement")
            @Nullable
            String handle,

            @Schema(description = "Vrai pour la ligne de l'utilisateur lui-même")
            boolean me) {

        static LadderRowDto from(Row row) {
            PublicIdentity identity = row.identity();
            return new LadderRowDto(
                    row.position(),
                    new RankDto(row.league().rank().tier(), row.league().rank().division()),
                    row.league().points(),
                    identity == null ? null : identity.displayName(),
                    identity == null ? null : identity.handle(),
                    row.me());
        }
    }

    @Schema(name = "RankedLadderMine")
    record LadderMineDto(
            int position,
            RankDto rank,
            int points,

            @Schema(description = "La part des joueurs classés dont il fait partie, depuis le haut : de 1 à 100")
            int topPercent) {

        static LadderMineDto from(Mine mine) {
            return new LadderMineDto(
                    mine.position(),
                    new RankDto(
                            mine.league().rank().tier(), mine.league().rank().division()),
                    mine.league().points(),
                    mine.topPercent());
        }
    }

    @Schema(name = "LiveQueueStatus")
    record LiveQueueDto(
            @Schema(description = "Vrai tant que le joueur attend un adversaire")
            boolean waiting,

            @Schema(description = "Le duel trouvé ; absent tant qu'il attend") @Nullable
            UUID duelId) {}
}
