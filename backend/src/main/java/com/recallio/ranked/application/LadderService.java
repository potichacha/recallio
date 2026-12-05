package com.recallio.ranked.application;

import com.recallio.content.SubjectDirectory;
import com.recallio.ranked.domain.League;
import com.recallio.ranked.domain.RankedRepositories.LadderEntry;
import com.recallio.ranked.domain.RankedRepositories.StandingRepository;
import com.recallio.ranked.domain.Season;
import com.recallio.user.PublicProfiles;
import com.recallio.user.PublicProfiles.PublicIdentity;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.jspecify.annotations.Nullable;

/**
 * Cas d'usage : l'échelle d'un sujet (ADR 0083), les joueurs classés de la saison en cours, du meilleur au moins bon.
 * Seuls les profils publics y ont leur nom et leur adresse (ADR 0043) : une ligne privée garde sa place, son rang et
 * ses points, sans rien qui dise de qui elle est. Chacun y lit sa propre place, où qu'elle soit.
 */
@ApplicationScoped
@Transactional(Transactional.TxType.SUPPORTS)
public class LadderService {

    public static final int MAX_PAGE_SIZE = 50;

    /** L'échelle ne se lit pas au-delà de cette ligne : ce sont « les meilleurs », pas la liste de tous les joueurs. */
    public static final int MAX_DEPTH = 1000;

    private static final int PERCENT = 100;

    private final StandingRepository standings;
    private final SubjectDirectory subjects;
    private final PublicProfiles profiles;
    private final Clock clock;

    public LadderService(
            StandingRepository standings, SubjectDirectory subjects, PublicProfiles profiles, Clock clock) {
        this.standings = standings;
        this.subjects = subjects;
        this.profiles = profiles;
        this.clock = clock;
    }

    /**
     * Une page de l'échelle, vue par l'utilisateur.
     *
     * @param page à partir de 0
     * @throws com.recallio.platform.domain.ResourceNotFoundException si aucun sujet publié ne porte ce slug
     */
    public Ladder page(UserRef user, String subjectSlug, int page, int size) {
        subjects.requirePublished(subjectSlug);
        Season season = Season.of(clock.instant());
        int offset = page * size;
        int limit = Math.clamp((long) MAX_DEPTH - offset, 0, size);
        List<LadderEntry> entries = limit == 0 ? List.of() : standings.ladder(subjectSlug, season, offset, limit);

        Set<UUID> shown = new HashSet<>();
        entries.forEach(entry -> shown.add(entry.userId()));
        shown.add(user.id());
        Map<UUID, PublicIdentity> identities = profiles.visibleAmong(shown);

        List<Row> rows = new ArrayList<>();
        for (int index = 0; index < entries.size(); index++) {
            LadderEntry entry = entries.get(index);
            rows.add(new Row(
                    offset + index + 1,
                    entry.league(),
                    identities.get(entry.userId()),
                    entry.userId().equals(user.id())));
        }
        int players = standings.ladderSize(subjectSlug, season);
        return new Ladder(
                subjectSlug,
                season,
                players,
                rows,
                mine(user, subjectSlug, season, players).orElse(null),
                identities.containsKey(user.id()));
    }

    private Optional<Mine> mine(UserRef user, String subjectSlug, Season season, int players) {
        Optional<League> league = standings
                .find(user.id(), subjectSlug)
                .filter(standing -> standing.season().equals(season))
                .flatMap(standing -> Optional.ofNullable(standing.league()));
        Optional<Integer> position = standings.ladderPosition(user.id(), subjectSlug, season);
        if (league.isEmpty() || position.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(new Mine(position.get(), league.get(), topPercent(position.get(), players)));
    }

    /** « Parmi les 18 % les mieux classés » : la part de l'échelle que la place du joueur ferme, arrondie au-dessus. */
    static int topPercent(int position, int players) {
        int counted = Math.max(players, position);
        return Math.clamp((long) Math.ceil((double) position * PERCENT / counted), 1, PERCENT);
    }

    /**
     * @param players les joueurs classés du sujet cette saison
     * @param mine la place de l'utilisateur ; absente s'il est en placement, ou n'a pas joué cette saison
     * @param publicProfile vrai si son profil est public : son nom figure alors sur sa ligne
     */
    public record Ladder(
            String subjectSlug,
            Season season,
            int players,
            List<Row> rows,
            @Nullable Mine mine,
            boolean publicProfile) {}

    /**
     * Une ligne de l'échelle.
     *
     * @param position sa place, à partir de 1
     * @param identity le nom et l'adresse du joueur si son profil est public ; rien sinon
     * @param me vrai pour la ligne de l'utilisateur lui-même
     */
    public record Row(int position, League league, @Nullable PublicIdentity identity, boolean me) {}

    /** @param topPercent la part des joueurs classés dont il fait partie, en comptant depuis le haut : de 1 à 100 */
    public record Mine(int position, League league, int topPercent) {}
}
