package com.recallio.friend.application;

import com.recallio.friend.domain.DuoQuest;
import com.recallio.friend.domain.DuoQuest.Progress;
import com.recallio.friend.domain.DuoQuestKind;
import com.recallio.friend.domain.DuoQuestRepository;
import com.recallio.friend.domain.DuoQuestStatus;
import com.recallio.friend.domain.FriendExceptions.DuoQuestAlreadyRunningException;
import com.recallio.friend.domain.FriendExceptions.DuoQuestCompletedException;
import com.recallio.friend.domain.FriendExceptions.DuoQuestNotFoundException;
import com.recallio.friend.domain.FriendExceptions.DuoQuestOverException;
import com.recallio.friend.domain.FriendExceptions.FriendNotFoundException;
import com.recallio.friend.domain.FriendWeek;
import com.recallio.friend.domain.Friendship;
import com.recallio.friend.domain.FriendshipRepository;
import com.recallio.platform.domain.IdGenerator;
import com.recallio.platform.domain.PersonalData;
import com.recallio.user.UserDirectory;
import com.recallio.user.UserRef;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.transaction.Transactional;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;

/**
 * Cas d'usage : la quête à deux (ADR 0081). L'un des deux amis la propose pour sa semaine en cours ; l'autre l'accepte,
 * la refuse, ou la laisse. Un compte n'est engagé que dans une quête par semaine : celui qui propose l'est dès sa
 * proposition, son ami à l'acceptation.
 */
@ApplicationScoped
public class DuoQuestService {

    private final DuoQuestRepository quests;
    private final FriendshipRepository friendships;
    private final DuoQuestScorer scorer;
    private final UserDirectory directory;
    private final IdGenerator idGenerator;
    private final Clock clock;

    public DuoQuestService(
            DuoQuestRepository quests,
            FriendshipRepository friendships,
            DuoQuestScorer scorer,
            UserDirectory directory,
            IdGenerator idGenerator,
            Clock clock) {
        this.quests = quests;
        this.friendships = friendships;
        this.scorer = scorer;
        this.directory = directory;
        this.idGenerator = idGenerator;
        this.clock = clock;
    }

    /** La quête de la semaine de l'utilisateur, s'il en a une, et celles que ses amis lui proposent. */
    @Transactional(Transactional.TxType.SUPPORTS)
    public Board board(UserRef me) {
        LocalDate today = today(me);
        // Une quête dont la semaine a commencé il y a moins de sept jours n'est pas finie.
        LocalDate since = today.minusDays(FriendWeek.DAYS - 1L);
        Optional<DuoQuest> mine = quests.engaged(me.id(), since).stream().findFirst();
        List<DuoQuest> proposals = quests.proposedTo(me.id(), since);
        Map<UUID, String> names = directory.displayNames(Stream.concat(mine.stream(), proposals.stream())
                .map(quest -> quest.otherThan(me.id()))
                .distinct()
                .toList());
        return new Board(
                FriendWeek.containing(today),
                mine.map(quest -> view(quest, me, names, today)).orElse(null),
                proposals.stream().map(quest -> view(quest, me, names, today)).toList());
    }

    /**
     * Propose une quête à un ami, pour la semaine en cours de l'utilisateur.
     *
     * @throws FriendNotFoundException si cette amitié n'est pas l'une des siennes
     * @throws DuoQuestAlreadyRunningException s'il est déjà engagé dans une quête à deux cette semaine
     */
    @Transactional
    public QuestView propose(UserRef me, UUID friendshipId, DuoQuestKind kind) {
        Friendship friendship = friendships.find(me.id(), friendshipId).orElseThrow(FriendNotFoundException::new);
        LocalDate today = today(me);
        DuoQuest quest = DuoQuest.propose(idGenerator.newId(), friendship, kind, today, clock.instant());
        quests.create(quest);
        if (!quests.join(quest.id(), me.id(), quest.weekStart())) {
            throw new DuoQuestAlreadyRunningException();
        }
        return view(quest, me, today);
    }

    /**
     * Accepte une quête proposée par un ami. Déjà acceptée, rien ne change.
     *
     * @throws DuoQuestNotFoundException si la quête n'existe pas, ou n'a pas été proposée à l'utilisateur
     * @throws DuoQuestOverException si sa semaine est finie pour lui
     * @throws DuoQuestAlreadyRunningException s'il est déjà engagé dans une autre quête cette semaine-là
     */
    @Transactional
    public QuestView accept(UserRef me, UUID questId) {
        DuoQuest quest = quests.lock(questId)
                .filter(candidate -> candidate.partnerId().equals(me.id()))
                .orElseThrow(DuoQuestNotFoundException::new);
        LocalDate today = today(me);
        if (quest.status() != DuoQuestStatus.PROPOSED) {
            return view(quest, me, today);
        }
        if (quest.week().isOverOn(today)) {
            throw new DuoQuestOverException();
        }
        if (!quests.join(quest.id(), me.id(), quest.weekStart())) {
            throw new DuoQuestAlreadyRunningException();
        }
        Instant now = clock.instant();
        quests.accept(quest.id(), now);
        DuoQuest accepted = withDates(quest, now, null);
        // Ce que les deux ont fait depuis lundi compte : l'objectif peut déjà être atteint.
        boolean completed = scorer.completeIfReached(accepted, me, now);
        return view(completed ? withDates(quest, now, now) : accepted, me, today);
    }

    /**
     * Retire une quête : celui qui l'a proposée l'annule, celui qui l'a reçue la refuse, et l'un comme l'autre peut
     * l'abandonner en cours de semaine. Les deux sont alors libres d'en commencer une autre.
     *
     * @throws DuoQuestNotFoundException si la quête n'existe pas, ou n'est pas l'une des siennes
     * @throws DuoQuestCompletedException si elle est terminée : son XP est attribuée
     */
    @Transactional
    public void withdraw(UserRef me, UUID questId) {
        DuoQuest quest = quests.lock(questId)
                .filter(candidate -> candidate.involves(me.id()))
                .orElseThrow(DuoQuestNotFoundException::new);
        if (quest.status() == DuoQuestStatus.COMPLETED) {
            throw new DuoQuestCompletedException();
        }
        quests.delete(quest.id());
    }

    private QuestView view(DuoQuest quest, UserRef me, LocalDate today) {
        return view(quest, me, directory.displayNames(List.of(quest.otherThan(me.id()))), today);
    }

    private QuestView view(DuoQuest quest, UserRef me, Map<UUID, String> names, LocalDate today) {
        // Tant que la quête n'est pas acceptée, rien ne se lit de l'activité de l'autre.
        Progress progress = quest.status() == DuoQuestStatus.PROPOSED ? null : scorer.progress(quest, me);
        return new QuestView(
                quest,
                names.getOrDefault(quest.otherThan(me.id()), PersonalData.DELETED_ACCOUNT_NAME),
                quest.proposerId().equals(me.id()),
                progress,
                quest.week().daysLeftOn(today));
    }

    private LocalDate today(UserRef me) {
        return LocalDate.now(clock.withZone(me.timezone()));
    }

    private static DuoQuest withDates(DuoQuest quest, @Nullable Instant acceptedAt, @Nullable Instant completedAt) {
        return new DuoQuest(
                quest.id(),
                quest.friendshipId(),
                quest.proposerId(),
                quest.partnerId(),
                quest.kind(),
                quest.weekStart(),
                quest.proposedAt(),
                acceptedAt,
                completedAt);
    }

    /**
     * @param week la semaine en cours de l'utilisateur
     * @param quest sa quête de la semaine : proposée par lui, en cours ou terminée ; absente s'il n'en a pas
     * @param proposals celles que ses amis lui proposent, la plus ancienne d'abord
     */
    public record Board(FriendWeek week, @Nullable QuestView quest, List<QuestView> proposals) {

        public Board {
            proposals = List.copyOf(proposals);
        }
    }

    /**
     * @param friendName le nom affiché de l'autre joueur
     * @param progress absente tant que la quête n'est pas acceptée
     * @param daysLeft les jours qu'il reste à l'utilisateur dans la semaine de la quête, aujourd'hui compris
     */
    public record QuestView(
            DuoQuest quest,
            String friendName,
            boolean proposedByMe,
            @Nullable Progress progress,
            int daysLeft) {}
}
