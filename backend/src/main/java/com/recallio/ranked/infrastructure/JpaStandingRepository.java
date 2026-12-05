package com.recallio.ranked.infrastructure;

import static com.recallio.ranked.infrastructure.SqlValues.integer;
import static com.recallio.ranked.infrastructure.SqlValues.number;

import com.recallio.ranked.domain.League;
import com.recallio.ranked.domain.Rank;
import com.recallio.ranked.domain.Rank.Tier;
import com.recallio.ranked.domain.RankedRepositories.Badge;
import com.recallio.ranked.domain.RankedRepositories.LadderEntry;
import com.recallio.ranked.domain.RankedRepositories.StandingRepository;
import com.recallio.ranked.domain.Season;
import com.recallio.ranked.domain.Standing;
import com.recallio.ranked.domain.glicko.Rating;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.persistence.EntityManager;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@ApplicationScoped
public class JpaStandingRepository implements StandingRepository {

    private static final String COLUMNS = """
            select user_id, subject_slug, season, rating, deviation, volatility, season_duels, wins, losses, draws,
                   peak_rating, league_step, league_points, league_shield, peak_step
            from ranked_standing
            """;

    /** Les joueurs classés d'un sujet pour une saison : ceux de l'échelle, que lit {@code ranked_standing_ladder_idx}. */
    private static final String ON_LADDER = """
            subject_slug = :subject and season = :season and league_step is not null
            and season_duels >= :placementDuels
            """;

    private final EntityManager entityManager;

    public JpaStandingRepository(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    @Override
    public Optional<Standing> find(UUID userId, String subjectSlug) {
        return one(COLUMNS + " where user_id = :userId and subject_slug = :subject", userId, subjectSlug);
    }

    @Override
    public Optional<Standing> lock(UUID userId, String subjectSlug) {
        return one(COLUMNS + " where user_id = :userId and subject_slug = :subject for update", userId, subjectSlug);
    }

    @Override
    public List<Standing> of(UUID userId) {
        List<?> rows = entityManager
                .createNativeQuery(COLUMNS + " where user_id = :userId order by subject_slug")
                .setParameter("userId", userId)
                .getResultList();
        return rows.stream().map(row -> toDomain((Object[]) row)).toList();
    }

    @Override
    public void save(Standing standing, Instant now) {
        League league = standing.league();
        Rank peakRank = standing.peakRank();
        // Qui ne bouge pas sur l'échelle garde son ancienneté à cette place : league_reached_at ne change pas.
        entityManager
                .createNativeQuery("""
                        insert into ranked_standing (user_id, subject_slug, season, rating, deviation, volatility,
                                                     season_duels, wins, losses, draws, peak_rating, updated_at,
                                                     league_step, league_points, league_shield, peak_step,
                                                     league_reached_at)
                        values (:userId, :subject, :season, :rating, :deviation, :volatility, :duels, :wins, :losses,
                                :draws, cast(:peak as double precision), :now,
                                cast(:leagueStep as smallint), cast(:leaguePoints as integer), :leagueShield,
                                cast(:peakStep as smallint),
                                cast(:reachedAt as timestamptz))
                        on conflict (user_id, subject_slug) do update
                        set season = excluded.season, rating = excluded.rating, deviation = excluded.deviation,
                            volatility = excluded.volatility, season_duels = excluded.season_duels,
                            wins = excluded.wins, losses = excluded.losses, draws = excluded.draws,
                            peak_rating = excluded.peak_rating, updated_at = excluded.updated_at,
                            league_step = excluded.league_step, league_points = excluded.league_points,
                            league_shield = excluded.league_shield, peak_step = excluded.peak_step,
                            league_reached_at = case
                                when ranked_standing.season = excluded.season
                                    and ranked_standing.league_step = excluded.league_step
                                    and ranked_standing.league_points = excluded.league_points
                                    and ranked_standing.league_reached_at is not null
                                then ranked_standing.league_reached_at
                                else excluded.league_reached_at
                            end
                        """)
                .setParameter("userId", standing.userId())
                .setParameter("subject", standing.subjectSlug())
                .setParameter("season", standing.season().id())
                .setParameter("rating", standing.rating().rating())
                .setParameter("deviation", standing.rating().deviation())
                .setParameter("volatility", standing.rating().volatility())
                .setParameter("duels", standing.seasonDuels())
                .setParameter("wins", standing.wins())
                .setParameter("losses", standing.losses())
                .setParameter("draws", standing.draws())
                .setParameter("peak", standing.peakRating())
                .setParameter("now", now)
                .setParameter(
                        "leagueStep", league == null ? null : league.rank().step())
                .setParameter("leaguePoints", league == null ? null : league.points())
                .setParameter("leagueShield", league == null ? 0 : league.shieldDuels())
                .setParameter("peakStep", peakRank == null ? null : peakRank.step())
                .setParameter("reachedAt", league == null ? null : now)
                .executeUpdate();
    }

    @Override
    public List<LadderEntry> ladder(String subjectSlug, Season season, int offset, int limit) {
        List<?> rows = entityManager
                .createNativeQuery(
                        "select user_id, league_step, league_points, league_shield from ranked_standing where "
                                + ON_LADDER
                                + " order by league_step desc, league_points desc, league_reached_at, user_id")
                .setParameter("subject", subjectSlug)
                .setParameter("season", season.id())
                .setParameter("placementDuels", Standing.PLACEMENT_DUELS)
                .setFirstResult(offset)
                .setMaxResults(limit)
                .getResultList();
        return rows.stream()
                .map(row -> {
                    Object[] columns = (Object[]) row;
                    return new LadderEntry(
                            (UUID) columns[0],
                            new League(Rank.ofStep(integer(columns[1])), integer(columns[2]), integer(columns[3])));
                })
                .toList();
    }

    @Override
    public int ladderSize(String subjectSlug, Season season) {
        return integer(entityManager
                .createNativeQuery("select count(*) from ranked_standing where " + ON_LADDER)
                .setParameter("subject", subjectSlug)
                .setParameter("season", season.id())
                .setParameter("placementDuels", Standing.PLACEMENT_DUELS)
                .getSingleResult());
    }

    @Override
    public Optional<Integer> ladderPosition(UUID userId, String subjectSlug, Season season) {
        // Les joueurs devant lui : un meilleur échelon, plus de points, ou arrivés avant lui au même total.
        List<?> rows = entityManager
                .createNativeQuery("""
                        select (select count(*) from ranked_standing other
                                where other.subject_slug = :subject and other.season = :season
                                  and other.league_step is not null and other.season_duels >= :placementDuels
                                  and (other.league_step > me.league_step
                                       or (other.league_step = me.league_step
                                           and (other.league_points > me.league_points
                                                or (other.league_points = me.league_points
                                                    and (other.league_reached_at < me.league_reached_at
                                                         or (other.league_reached_at = me.league_reached_at
                                                             and other.user_id < me.user_id)))))))
                        from ranked_standing me
                        where me.user_id = :userId and me.subject_slug = :subject and me.season = :season
                          and me.league_step is not null and me.season_duels >= :placementDuels
                        """)
                .setParameter("userId", userId)
                .setParameter("subject", subjectSlug)
                .setParameter("season", season.id())
                .setParameter("placementDuels", Standing.PLACEMENT_DUELS)
                .getResultList();
        return rows.stream().findFirst().map(ahead -> integer(ahead) + 1);
    }

    @Override
    public void award(UUID userId, String subjectSlug, Season season, Tier tier, Instant now) {
        entityManager
                .createNativeQuery("""
                        insert into ranked_badge (user_id, subject_slug, season, tier, awarded_at)
                        values (:userId, :subject, :season, :tier, :now)
                        on conflict (user_id, subject_slug, season) do nothing
                        """)
                .setParameter("userId", userId)
                .setParameter("subject", subjectSlug)
                .setParameter("season", season.id())
                .setParameter("tier", tier.name())
                .setParameter("now", now)
                .executeUpdate();
    }

    @Override
    public List<Badge> badges(UUID userId) {
        List<?> rows = entityManager
                .createNativeQuery("""
                        select subject_slug, season, tier from ranked_badge
                        where user_id = :userId order by season desc, subject_slug
                        """)
                .setParameter("userId", userId)
                .getResultList();
        return rows.stream()
                .map(row -> {
                    Object[] columns = (Object[]) row;
                    return new Badge(
                            (String) columns[0], Season.parse((String) columns[1]), Tier.valueOf((String) columns[2]));
                })
                .toList();
    }

    private Optional<Standing> one(String sql, UUID userId, String subjectSlug) {
        List<?> rows = entityManager
                .createNativeQuery(sql)
                .setParameter("userId", userId)
                .setParameter("subject", subjectSlug)
                .getResultList();
        return rows.stream().findFirst().map(row -> toDomain((Object[]) row));
    }

    private static Standing toDomain(Object[] row) {
        return new Standing(
                (UUID) row[0],
                (String) row[1],
                Season.parse((String) row[2]),
                new Rating(number(row[3]), number(row[4]), number(row[5])),
                integer(row[6]),
                integer(row[7]),
                integer(row[8]),
                integer(row[9]),
                row[10] == null ? null : number(row[10]),
                row[11] == null || row[12] == null
                        ? null
                        : new League(Rank.ofStep(integer(row[11])), integer(row[12]), integer(row[13])),
                row[14] == null ? null : Rank.ofStep(integer(row[14])));
    }
}
