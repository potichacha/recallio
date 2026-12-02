package com.recallio.friend.application;

import com.recallio.friend.application.FriendCircles.Circle;
import com.recallio.friend.application.FriendCircles.Member;
import com.recallio.friend.domain.DuoStreak;
import com.recallio.friend.domain.FriendExceptions.FriendNotFoundException;
import com.recallio.friend.domain.FriendLeague;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.friend.domain.Friendship;
import com.recallio.friend.domain.FriendshipRepository;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import org.jboss.logging.Logger;
import org.jspecify.annotations.Nullable;

/**
 * Cas d'usage : les amis d'un utilisateur, la série à deux qu'il tient avec chacun, et la ligue de la semaine (ADR
 * 0081). D'un ami, on ne lit que son nom affiché et ses jours tenus : ni ses sujets, ni son XP, ni son profil.
 */
@ApplicationScoped
public class FriendService {

    private static final Logger LOG = Logger.getLogger(FriendService.class);

    /** La plus longue série d'abord : c'est celle que l'écran met en avant. À égalité, l'ordre des noms. */
    private static final Comparator<FriendView> BEST_STREAK_FIRST = Comparator.comparingInt(
                    (FriendView friend) -> friend.streak().days())
            .reversed()
            .thenComparing(friend -> friend.displayName().toLowerCase(Locale.ROOT))
            .thenComparing(friend -> friend.friendship().id());

    private final FriendshipRepository friendships;
    private final FriendCircles circles;

    public FriendService(FriendshipRepository friendships, FriendCircles circles) {
        this.friendships = friendships;
        this.circles = circles;
    }

    /** Ses amis, chacun avec la série à deux et sa semaine. La liste est bornée par le nombre maximal d'amis. */
    @Transactional(Transactional.TxType.SUPPORTS)
    public Friends friends(UserRef me) {
        List<Friendship> mine = friendships.of(me.id());
        Circle circle = circle(me, mine);
        FriendWeek week = FriendWeek.containing(circle.me().today());
        List<FriendView> views = mine.stream()
                .map(friendship -> view(friendship, circle, week))
                .sorted(BEST_STREAK_FIRST)
                .toList();
        return new Friends(week, views);
    }

    /**
     * La ligue de la semaine en cours, celle de l'utilisateur : ses amis et lui, sur leurs jours tenus. Sans ami, pas
     * de ligue : aucune ligne.
     */
    @Transactional(Transactional.TxType.SUPPORTS)
    public League league(UserRef me) {
        List<Friendship> mine = friendships.of(me.id());
        Circle circle = circle(me, mine);
        FriendWeek week = FriendWeek.containing(circle.me().today());
        if (mine.isEmpty()) {
            return new League(week, List.of());
        }
        Map<UUID, UUID> friendshipIds = mine.stream().collect(Collectors.toMap(Friendship::friendId, Friendship::id));
        List<FriendLeague.Player> players = new ArrayList<>();
        players.add(player(circle.me(), week));
        circle.friends().forEach(friend -> players.add(player(friend, week)));
        List<LeagueEntry> entries = FriendLeague.rank(players).stream()
                .map(standing -> new LeagueEntry(
                        standing.rank(),
                        standing.player().displayName(),
                        standing.player().userId().equals(me.id()),
                        friendshipIds.get(standing.player().userId()),
                        standing.player().week()))
                .toList();
        return new League(week, entries);
    }

    /**
     * Retire un ami : l'amitié cesse pour les deux, sans prévenir, et leurs quêtes à deux partent avec elle.
     *
     * @throws FriendNotFoundException si cette amitié n'est pas l'une des siennes
     */
    @Transactional
    public void remove(UserRef me, UUID friendshipId) {
        Friendship friendship = friendships.find(me.id(), friendshipId).orElseThrow(FriendNotFoundException::new);
        friendships.delete(friendship.id());
        LOG.infof("L'amitié %s est retirée", friendship.id());
    }

    private Circle circle(UserRef me, List<Friendship> mine) {
        return circles.of(me, mine.stream().map(Friendship::friendId).toList());
    }

    private static FriendView view(Friendship friendship, Circle circle, FriendWeek week) {
        Member friend = circle.friend(friendship.friendId());
        return new FriendView(
                friendship,
                friend.displayName(),
                DuoStreak.of(circle.me().player(), friend.player()),
                week.held(friend.heldDays()));
    }

    private static FriendLeague.Player player(Member member, FriendWeek week) {
        return new FriendLeague.Player(member.userId(), member.displayName(), week.held(member.heldDays()));
    }

    /** @param week la semaine en cours de l'utilisateur, dans son fuseau */
    public record Friends(FriendWeek week, List<FriendView> friends) {

        public Friends {
            friends = List.copyOf(friends);
        }
    }

    /** @param week du lundi au dimanche de la semaine de l'utilisateur, vrai pour chaque jour que l'ami a tenu */
    public record FriendView(Friendship friendship, String displayName, DuoStreak streak, List<Boolean> week) {

        public FriendView {
            week = List.copyOf(week);
        }
    }

    public record League(FriendWeek week, List<LeagueEntry> entries) {

        public League {
            entries = List.copyOf(entries);
        }
    }

    /**
     * @param friendshipId l'amitié avec ce joueur ; absente pour l'utilisateur lui-même
     * @param week du lundi au dimanche, vrai pour chaque jour tenu
     */
    public record LeagueEntry(
            int rank,
            String displayName,
            boolean me,
            @Nullable UUID friendshipId,
            List<Boolean> week) {

        public LeagueEntry {
            week = List.copyOf(week);
        }

        public int heldDays() {
            return (int) week.stream().filter(Boolean::booleanValue).count();
        }
    }
}
