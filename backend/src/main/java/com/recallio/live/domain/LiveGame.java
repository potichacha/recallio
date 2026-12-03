package com.recallio.live.domain;

import com.recallio.live.domain.LiveExceptions.GameNotFinishedException;
import com.recallio.live.domain.LiveExceptions.HostOnlyException;
import com.recallio.live.domain.LiveExceptions.LiveGameFullException;
import com.recallio.live.domain.LiveExceptions.LiveGameStartedException;
import com.recallio.live.domain.LiveExceptions.NoPlayersException;
import com.recallio.live.domain.LiveExceptions.NotACodeGameException;
import com.recallio.live.domain.LiveExceptions.NotInGameException;
import com.recallio.live.domain.LiveExceptions.RoundClosedException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.function.Supplier;
import java.util.stream.IntStream;
import org.jspecify.annotations.Nullable;

/**
 * Une partie live (CLAUDE.md, section 6.5 ; ADR 0021 et 0022). Elle est de l'une de deux sortes :
 *
 * <ul>
 *   <li>la partie <em>d'un groupe</em> : un membre l'ouvre sur un sujet du groupe, les membres la rejoignent ;
 *   <li>la partie <em>à code</em> (ADR 0080) : n'importe qui l'ouvre sur un ou plusieurs sujets, avec ses réglages, et on
 *       la rejoint par son code à six chiffres. Qui a donné le bon code y a une <em>place</em>, avec son pseudo et sa
 *       couleur, et la garde : il peut se reconnecter à tout moment. Si l'hôte le permet, on y entre aussi sans compte,
 *       en <em>invité</em> (ADR 0082) : une place comme une autre, prouvée par un jeton, et jamais le rôle d'hôte.
 * </ul>
 *
 * <p>Dans les deux cas l'hôte la démarre, et la même question est posée à tous au même moment. Le déroulé est une machine
 * à états pilotée par le temps : {@code LOBBY} → ({@code QUESTION} → {@code REVEAL}) × N → {@code FINISHED}. Chaque
 * méthode reçoit l'instant présent : la partie ne lit jamais d'horloge, ce qui la rend testable. Elle se partage entre
 * les connexions de ses joueurs et le minuteur, d'où les méthodes {@code synchronized}.
 *
 * <p>Un joueur peut avoir plusieurs connexions (deux onglets) : il reste dans la partie tant qu'il en garde une.
 */
public final class LiveGame {

    /** Au-delà, le classement en direct n'est plus lisible et la diffusion coûte cher. */
    public static final int MAX_PLAYERS = 50;

    /** Une salle restée vide aussi longtemps est abandonnée : l'hôte l'a ouverte sans jamais la rejoindre. */
    public static final Duration ABANDONED_AFTER = Duration.ofMinutes(5);

    /** Une partie finie reste affichée (podium) ce temps-là, puis quitte la mémoire. */
    public static final Duration KEPT_AFTER_END = Duration.ofMinutes(10);

    /**
     * Une partie à code jamais démarrée ferme au bout de ce temps, même avec du monde dans la salle : son code retourne
     * au tirage (ADR 0080).
     */
    public static final Duration LOBBY_LIFETIME = Duration.ofMinutes(30);

    /**
     * Le nom d'un invité dans le résultat conservé (ADR 0082) : son pseudo ne quitte pas la mémoire de la partie, il
     * n'aurait aucun compte d'où le faire effacer.
     */
    public static final String GUEST_RESULT_NAME = "Invité";

    private final UUID id;
    /** Absent pour une partie à code. */
    private final @Nullable UUID groupId;
    /** Absent pour une partie de groupe. */
    private final @Nullable GameCode code;

    private final Instant createdAt;
    /** Les places d'une partie à code : qui a donné le bon code, connecté ou non. Vide pour une partie de groupe. */
    private final Map<UUID, Seat> seats = new LinkedHashMap<>();
    /**
     * Les invités parmi les places (ADR 0082) : pour chacun, l'empreinte du jeton qui prouve que la place est la sienne.
     * Ils meurent avec la partie.
     */
    private final Map<UUID, GuestPass> guests = new LinkedHashMap<>();

    private final Map<UUID, Player> players = new LinkedHashMap<>();
    /** Tous ceux qui ont joué, même partis depuis : ils gardent leurs points au classement. */
    private final Map<UUID, Seat> participants = new LinkedHashMap<>();
    /** Les réponses de chaque question, par joueur. */
    private final List<Map<UUID, Answer>> answers = new ArrayList<>();
    /** L'instant où chaque question a été posée : la rapidité d'une réponse se mesure depuis. */
    private final List<Instant> askedAt = new ArrayList<>();

    private List<String> subjectSlugs;
    /** Les réglages d'une partie à code ; absents pour une partie de groupe. */
    private @Nullable CodeGameSettings settings;
    /** Les connexions d'un hôte qui présente sans jouer : il suit la partie, hors des joueurs et du classement. */
    private int presenterConnections;

    private LiveGameStatus status = LiveGameStatus.LOBBY;
    private List<LiveQuestion> questions = List.of();
    private @Nullable LiveTiming timing;
    private int round = -1;
    private @Nullable Instant phaseEndsAt;
    private @Nullable Instant startedAt;
    private @Nullable Instant finishedAt;
    /** Change si l'hôte quitte la salle d'attente : quelqu'un doit pouvoir démarrer la partie. */
    private UUID hostId;
    /** La partie ouverte pour « rejouer avec les mêmes joueurs », une fois celle-ci finie. */
    private @Nullable UUID rematchGameId;
    /** Vrai quand l'hôte a quitté la salle d'attente en n'y laissant que des invités : personne ne peut la démarrer. */
    private boolean leftToGuests;

    /** Une partie de groupe, sur un sujet du groupe. */
    public LiveGame(UUID id, UUID groupId, String subjectSlug, UUID hostId, Instant createdAt) {
        this.id = id;
        this.groupId = groupId;
        this.code = null;
        this.subjectSlugs = List.of(subjectSlug);
        this.hostId = hostId;
        this.createdAt = createdAt;
    }

    private LiveGame(UUID id, GameCode code, CodeGameSettings settings, UUID hostId, Instant createdAt) {
        this.id = id;
        this.groupId = null;
        this.code = code;
        this.settings = settings;
        this.subjectSlugs = settings.subjectSlugs();
        this.hostId = hostId;
        this.createdAt = createdAt;
    }

    /**
     * Une partie à code (ADR 0080), en salle d'attente.
     *
     * @param seats ceux qui y ont déjà leur place : l'hôte, et les joueurs de la partie d'avant pour une revanche
     */
    public static LiveGame withCode(
            UUID id, GameCode code, CodeGameSettings settings, UUID hostId, Map<UUID, Seat> seats, Instant createdAt) {
        if (!seats.containsKey(hostId)) {
            throw new IllegalArgumentException("L'hôte a sa place dans sa partie");
        }
        LiveGame game = new LiveGame(id, code, settings, hostId, createdAt);
        game.seats.putAll(seats);
        return game;
    }

    public UUID id() {
        return id;
    }

    /** Le groupe de la partie ; {@code null} pour une partie à code. */
    public @Nullable UUID groupId() {
        return groupId;
    }

    public boolean isCodeGame() {
        return code != null;
    }

    /** Le code tiré pour la partie, qu'il vaille encore ou non ; {@code null} pour une partie de groupe. */
    public @Nullable GameCode code() {
        return code;
    }

    /** Le code tant qu'il vaut : en salle d'attente. Une partie commencée ne se rejoint plus par son code. */
    public synchronized @Nullable GameCode openCode() {
        return status == LiveGameStatus.LOBBY ? code : null;
    }

    /** Le sujet de la partie, ou le premier si elle en mêle plusieurs. */
    public synchronized String subjectSlug() {
        return subjectSlugs.getFirst();
    }

    /** Les réglages d'une partie à code ; {@code null} pour une partie de groupe. */
    public synchronized @Nullable CodeGameSettings settings() {
        return settings;
    }

    /** Vrai si l'utilisateur a sa place dans cette partie à code. */
    public synchronized boolean hasSeat(UUID userId) {
        return seats.containsKey(userId);
    }

    /**
     * Les places des comptes : de quoi inviter les mêmes joueurs à la partie suivante. Un invité n'en est pas : son
     * jeton ne vaut que pour cette partie, il rejoint la suivante par son code (ADR 0082).
     */
    public synchronized Map<UUID, Seat> seats() {
        Map<UUID, Seat> accounts = new LinkedHashMap<>(seats);
        accounts.keySet().removeAll(guests.keySet());
        return accounts;
    }

    /** Vrai si la partie, en salle d'attente, se rejoint sans compte : son hôte ne l'a pas réservée aux comptes. */
    public synchronized boolean acceptsGuests() {
        CodeGameSettings current = settings;
        return code != null && current != null && current.guestsAllowed() && status == LiveGameStatus.LOBBY;
    }

    /** Vrai si ce joueur est un invité de la partie. */
    public synchronized boolean isGuest(UUID playerId) {
        return guests.containsKey(playerId);
    }

    /**
     * L'invité de cette partie qui détient ce jeton, s'il vaut encore. Chaque empreinte gardée est comparée, en temps
     * constant, sans s'arrêter à la première qui convient : le temps de la réponse ne dit rien du jeton.
     */
    public synchronized Optional<UUID> guestHolding(String presentedToken, Instant now) {
        String presented = GuestToken.digestOf(presentedToken);
        @Nullable UUID holder = null;
        for (Map.Entry<UUID, GuestPass> guest : guests.entrySet()) {
            boolean same = GuestToken.sameDigest(guest.getValue().tokenDigest(), presented);
            if (same && now.isBefore(guest.getValue().expiresAt())) {
                holder = guest.getKey();
            }
        }
        return Optional.ofNullable(holder);
    }

    /**
     * Vrai si l'hôte a quitté la salle d'attente en n'y laissant que des invités (ADR 0082) : un invité ne devient
     * jamais l'hôte, la partie est à fermer.
     */
    public synchronized boolean isLeftToGuests() {
        return leftToGuests;
    }

    /** Le pseudo de l'hôte, s'il a une place ou s'il a joué : « Partie de Lina ». */
    public synchronized @Nullable String hostName() {
        Seat seat = seats.get(hostId);
        Seat known = seat == null ? participants.get(hostId) : seat;
        return known == null ? null : known.displayName();
    }

    /** Vrai si l'utilisateur est l'hôte d'une partie qui n'est pas finie : la limite de parties par compte. */
    public synchronized boolean isUnfinishedAndHostedBy(UUID userId) {
        return status != LiveGameStatus.FINISHED && hostId.equals(userId);
    }

    /**
     * Donne sa place à qui a présenté le bon code, avec son pseudo et sa couleur ; le redonner les met à jour.
     *
     * @return l'état de la partie, ou vide si elle a démarré entre-temps : son code ne vaut plus
     * @throws LiveGameFullException si la partie compte déjà {@link #MAX_PLAYERS} places
     */
    public synchronized Optional<Snapshot> admit(UUID userId, String displayName, PlayerColor color) {
        if (code == null || status != LiveGameStatus.LOBBY) {
            return Optional.empty();
        }
        if (!seats.containsKey(userId) && seats.size() >= MAX_PLAYERS) {
            throw new LiveGameFullException(MAX_PLAYERS);
        }
        Seat seat = new Seat(displayName, color);
        seats.put(userId, seat);
        Player connected = players.get(userId);
        if (connected != null) {
            players.put(userId, new Player(userId, seat, connected.joinedAt(), connected.connections()));
            participants.put(userId, seat);
        }
        return Optional.of(snapshot());
    }

    /**
     * Donne une place à un invité, sans compte, qui a présenté le bon code (ADR 0082). Son pseudo est rendu unique dans
     * la partie : deux « Sam » deviennent « Sam » et « Sam 2 », et personne ne prend le nom de l'hôte.
     *
     * @param token le jeton qui prouvera que la place est la sienne ; la partie n'en garde que l'empreinte
     * @return l'état de la partie, ou vide si elle n'accueille pas d'invité : partie de groupe, partie démarrée, ou
     *     réservée aux comptes par son hôte
     * @throws LiveGameFullException si la partie compte déjà {@link #MAX_PLAYERS} places
     */
    public synchronized Optional<Snapshot> admitGuest(
            UUID guestId, String displayName, PlayerColor color, GuestToken token, Instant now) {
        if (!acceptsGuests()) {
            return Optional.empty();
        }
        if (seats.size() >= MAX_PLAYERS) {
            throw new LiveGameFullException(MAX_PLAYERS);
        }
        seats.put(guestId, new Seat(uniqueName(displayName), color));
        guests.put(guestId, new GuestPass(token.digest(), now.plus(GuestToken.LIFETIME)));
        return Optional.of(snapshot());
    }

    /** Le pseudo, ou le pseudo suivi du premier numéro libre si une place le porte déjà, à la casse près. */
    private String uniqueName(String displayName) {
        List<String> taken = seats.values().stream()
                .map(seat -> seat.displayName().toLowerCase(Locale.ROOT))
                .toList();
        String candidate = displayName;
        for (int number = 2; taken.contains(candidate.toLowerCase(Locale.ROOT)); number++) {
            String suffix = " " + number;
            int kept = Math.min(displayName.length(), GuestName.MAX_LENGTH - suffix.length());
            candidate = displayName.substring(0, kept).stripTrailing() + suffix;
        }
        return candidate;
    }

    /**
     * Une connexion de plus pour ce joueur ; il entre dans la partie à sa première connexion, même en cours de partie.
     * Dans une partie à code, son pseudo et sa couleur sont ceux de sa place ; un hôte qui présente est connecté sans
     * être un joueur.
     *
     * @param displayName son nom, pour une partie de groupe
     * @throws LiveGameFullException si la partie compte déjà {@link #MAX_PLAYERS} joueurs
     */
    public synchronized Snapshot join(UUID userId, String displayName, Instant now) {
        if (presents(userId)) {
            presenterConnections++;
            return snapshot();
        }
        Player current = players.get(userId);
        if (current == null && players.size() >= MAX_PLAYERS) {
            throw new LiveGameFullException(MAX_PLAYERS);
        }
        Seat seat = seats.getOrDefault(userId, new Seat(displayName, PlayerColor.DEFAULT));
        players.put(
                userId,
                current == null
                        ? new Player(userId, seat, now, 1)
                        : current.withConnections(current.connections() + 1));
        participants.putIfAbsent(userId, seat);
        return snapshot();
    }

    /**
     * Une connexion de moins ; le joueur quitte la partie avec sa dernière connexion. Si tous ceux qui restent ont déjà
     * répondu, la correction est révélée sans attendre. Si c'était l'hôte, en salle d'attente, le rôle passe au joueur
     * présent arrivé le plus tôt : sinon personne ne pourrait démarrer.
     */
    public synchronized Snapshot leave(UUID userId, Instant now) {
        if (presents(userId) && presenterConnections > 0) {
            presenterConnections--;
            if (presenterConnections == 0) {
                handOverHostIfNeeded(userId);
            }
            return snapshot();
        }
        Player current = players.get(userId);
        if (current != null) {
            if (current.connections() > 1) {
                players.put(userId, current.withConnections(current.connections() - 1));
            } else {
                players.remove(userId);
                handOverHostIfNeeded(userId);
                revealIfEveryoneAnswered(now);
            }
        }
        return snapshot();
    }

    /** Vrai pour l'hôte d'une partie à code qui a choisi de la présenter sans jouer. */
    private boolean presents(UUID userId) {
        CodeGameSettings current = settings;
        return current != null && !current.hostPlays() && userId.equals(hostId);
    }

    /** Le rôle passe au premier arrivé qui a un compte ; un invité n'en hérite jamais (ADR 0082). */
    private void handOverHostIfNeeded(UUID leaving) {
        if (status != LiveGameStatus.LOBBY || !leaving.equals(hostId) || players.isEmpty()) {
            return;
        }
        Optional<UUID> heir = players.keySet().stream()
                .filter(playerId -> !guests.containsKey(playerId))
                .findFirst();
        if (heir.isEmpty()) {
            leftToGuests = true;
            return;
        }
        hostId = heir.get();
        CodeGameSettings current = settings;
        if (current != null) {
            // Le nouvel hôte est un joueur : il le reste.
            settings = current.withHostPlaying();
        }
    }

    /**
     * L'hôte change les réglages d'une partie à code, tant qu'elle n'a pas démarré. S'il passe de joueur à présentateur,
     * ou l'inverse, ses connexions le suivent.
     *
     * @throws NotACodeGameException pour une partie de groupe, dont les réglages sont ceux du groupe
     * @throws HostOnlyException si {@code userId} n'est pas l'hôte
     * @throws LiveGameStartedException si la partie a déjà démarré
     */
    public synchronized Snapshot updateSettings(UUID userId, CodeGameSettings updated, Instant now) {
        CodeGameSettings current = settings;
        if (current == null) {
            throw new NotACodeGameException();
        }
        requireHost(userId);
        if (status != LiveGameStatus.LOBBY) {
            throw new LiveGameStartedException();
        }
        settings = updated;
        subjectSlugs = updated.subjectSlugs();
        if (current.hostPlays() && !updated.hostPlays()) {
            Player host = players.remove(hostId);
            participants.remove(hostId);
            presenterConnections = host == null ? 0 : host.connections();
        } else if (!current.hostPlays() && updated.hostPlays() && presenterConnections > 0) {
            Seat seat = seats.getOrDefault(hostId, new Seat("", PlayerColor.DEFAULT));
            players.put(hostId, new Player(hostId, seat, now, presenterConnections));
            participants.put(hostId, seat);
            presenterConnections = 0;
        }
        return snapshot();
    }

    /**
     * L'hôte démarre la partie : la première question est posée à tous.
     *
     * @throws HostOnlyException si {@code userId} n'est pas l'hôte
     * @throws LiveGameStartedException si la partie a déjà démarré
     * @throws NoPlayersException si l'hôte présente et que personne n'a rejoint la partie
     */
    public synchronized Snapshot start(UUID userId, List<LiveQuestion> series, LiveTiming rhythm, Instant now) {
        requireHost(userId);
        if (status != LiveGameStatus.LOBBY) {
            throw new LiveGameStartedException();
        }
        if (presents(userId) && players.isEmpty()) {
            throw new NoPlayersException();
        }
        if (series.isEmpty()) {
            throw new IllegalArgumentException("Une partie a au moins une question");
        }
        questions = List.copyOf(series);
        timing = rhythm;
        startedAt = now;
        ask(0, now);
        return snapshot();
    }

    /**
     * Enregistre la réponse d'un joueur à la question en cours. Seule la première compte : la renvoyer ne change rien.
     * Quand tous les joueurs présents ont répondu, la correction est révélée sans attendre la fin du chrono.
     *
     * @throws NotInGameException si l'utilisateur n'est pas connecté à la partie, ou s'il la présente sans jouer
     * @throws RoundClosedException si la question n'attend plus de réponse (chrono écoulé, ou autre question)
     */
    public synchronized Snapshot answer(UUID userId, int questionIndex, Set<Integer> selected, Instant now) {
        if (!players.containsKey(userId)) {
            throw new NotInGameException();
        }
        Instant endsAt = phaseEndsAt;
        if (status != LiveGameStatus.QUESTION || questionIndex != round || endsAt == null || now.isAfter(endsAt)) {
            throw new RoundClosedException();
        }
        answers.get(round)
                .putIfAbsent(
                        userId,
                        new Answer(Set.copyOf(selected), questions.get(round).isCorrect(selected), now));
        revealIfEveryoneAnswered(now);
        return snapshot();
    }

    /**
     * L'hôte passe à la réponse sans attendre la fin du chrono (« Passer à la réponse », sur son écran) : ceux qui
     * n'ont pas répondu ne marquent rien.
     *
     * @throws HostOnlyException si {@code userId} n'est pas l'hôte
     * @throws RoundClosedException si aucune question n'attend de réponse
     */
    public synchronized Snapshot skipToReveal(UUID userId, Instant now) {
        requireHost(userId);
        if (status != LiveGameStatus.QUESTION) {
            throw new RoundClosedException();
        }
        reveal(now);
        return snapshot();
    }

    /**
     * « Rejouer avec les mêmes joueurs » : la partie suivante, ouverte une seule fois. Un second appel rend la même
     * tant qu'elle existe.
     *
     * @param stillOpen dit si la partie déjà ouverte pour rejouer existe encore
     * @param opener ouvre la partie suivante et rend son identifiant
     * @throws NotACodeGameException pour une partie de groupe
     * @throws HostOnlyException si {@code userId} n'est pas l'hôte
     * @throws GameNotFinishedException si la partie n'est pas finie
     */
    public synchronized UUID rematch(UUID userId, Predicate<UUID> stillOpen, Supplier<UUID> opener) {
        if (code == null) {
            throw new NotACodeGameException();
        }
        requireHost(userId);
        if (status != LiveGameStatus.FINISHED) {
            throw new GameNotFinishedException();
        }
        UUID existing = rematchGameId;
        if (existing != null && stillOpen.test(existing)) {
            return existing;
        }
        UUID opened = opener.get();
        rematchGameId = opened;
        return opened;
    }

    private void requireHost(UUID userId) {
        if (!userId.equals(hostId)) {
            throw new HostOnlyException();
        }
    }

    /**
     * Fait avancer la partie si l'étape en cours est arrivée à son terme : question → correction → question suivante →
     * … → fin. Sans effet avant l'échéance : un réveil du minuteur en double ou en avance ne change rien.
     *
     * @return vrai si la partie a changé d'étape
     */
    public synchronized boolean advance(Instant now) {
        Instant endsAt = phaseEndsAt;
        if (endsAt == null || now.isBefore(endsAt)) {
            return false;
        }
        if (status == LiveGameStatus.QUESTION) {
            reveal(now);
        } else if (round + 1 < questions.size()) {
            ask(round + 1, now);
        } else {
            status = LiveGameStatus.FINISHED;
            phaseEndsAt = null;
            finishedAt = now;
        }
        return true;
    }

    /**
     * Le résultat d'une partie finie, à conserver.
     *
     * @throws IllegalStateException si la partie n'est pas finie
     */
    public synchronized LiveGameResult result() {
        Instant started = startedAt;
        Instant finished = finishedAt;
        if (status != LiveGameStatus.FINISHED || started == null || finished == null) {
            throw new IllegalStateException("La partie " + id + " n'est pas finie");
        }
        // Un invité garde sa ligne, pour que le classement reste entier, mais pas son pseudo (ADR 0082).
        List<Standing> kept = standings().stream()
                .map(standing -> standing.guest() ? standing.named(GUEST_RESULT_NAME) : standing)
                .toList();
        return new LiveGameResult(
                id, groupId, subjectSlugs.getFirst(), hostId, started, finished, questions.size(), kept, subjectSlugs);
    }

    /** L'échéance de l'étape en cours ; aucune en salle d'attente ni une fois la partie finie. */
    public synchronized @Nullable Instant phaseEndsAt() {
        return phaseEndsAt;
    }

    /** Vrai si plus personne n'est connecté à la partie, ni joueur, ni hôte qui présente. */
    public synchronized boolean isEmpty() {
        return players.isEmpty() && presenterConnections == 0;
    }

    /** La partie ne bloque plus son groupe : finie, ou salle restée vide au-delà de {@link #ABANDONED_AFTER}. */
    public synchronized boolean isOverAt(Instant now) {
        return status == LiveGameStatus.FINISHED || isAbandonedAt(now);
    }

    /**
     * La partie peut quitter la mémoire, même si des joueurs y sont encore connectés : salle abandonnée, partie finie
     * depuis plus de {@link #KEPT_AFTER_END}, ou partie à code jamais démarrée après {@link #LOBBY_LIFETIME}.
     */
    public synchronized boolean isExpiredAt(Instant now) {
        Instant finished = finishedAt;
        return isAbandonedAt(now)
                || isLobbyOutdatedAt(now)
                || (finished != null && !now.isBefore(finished.plus(KEPT_AFTER_END)));
    }

    /** L'instant où la partie pourra quitter la mémoire si rien ne change : celui à vérifier. */
    public synchronized Instant expiryCheckAt() {
        Instant finished = finishedAt;
        return finished != null ? finished.plus(KEPT_AFTER_END) : createdAt.plus(ABANDONED_AFTER);
    }

    /** L'instant où une partie à code encore en salle d'attente ferme, quoi qu'il arrive. */
    public Instant lobbyDeadline() {
        return createdAt.plus(LOBBY_LIFETIME);
    }

    private boolean isAbandonedAt(Instant now) {
        return status == LiveGameStatus.LOBBY && isEmpty() && !now.isBefore(createdAt.plus(ABANDONED_AFTER));
    }

    private boolean isLobbyOutdatedAt(Instant now) {
        return code != null && status == LiveGameStatus.LOBBY && !now.isBefore(lobbyDeadline());
    }

    /** L'état de la partie, figé : ce qui est diffusé aux joueurs. */
    public synchronized Snapshot snapshot() {
        Map<UUID, Answer> current = round >= 0 ? answers.get(round) : Map.of();
        List<PlayerView> views = players.values().stream()
                .map(player -> new PlayerView(
                        player.userId(),
                        player.seat().displayName(),
                        player.userId().equals(hostId),
                        current.containsKey(player.userId()),
                        player.seat().color(),
                        guests.containsKey(player.userId())))
                .toList();
        return new Snapshot(
                id,
                groupId,
                subjectSlugs.getFirst(),
                hostId,
                createdAt,
                status,
                views,
                currentRound(current),
                standings(),
                subjectSlugs,
                status == LiveGameStatus.LOBBY ? code : null,
                settings,
                rematchGameId);
    }

    /**
     * Le classement, sur les questions déjà corrigées : pendant le chrono, la question en cours n'y entre pas, il ne
     * révèle donc rien des réponses. Les ex æquo partagent leur rang (1, 1, 3).
     */
    private List<Standing> standings() {
        int revealed = status == LiveGameStatus.QUESTION ? round : round + 1;
        // Avant la deuxième correction, tout le monde était à zéro : il n'y a pas de place d'avant à comparer.
        Map<UUID, Integer> ranksBefore = revealed >= 2 ? ranks(scores(revealed - 1)) : Map.of();
        List<Score> scores = scores(revealed);
        Map<UUID, Integer> ranks = ranks(scores);
        return scores.stream()
                .map(score -> new Standing(
                        ranks.getOrDefault(score.userId(), scores.size()),
                        score.userId(),
                        score.seat().displayName(),
                        score.points(),
                        score.correct(),
                        score.lastPoints(),
                        score.seat().color(),
                        ranksBefore.get(score.userId()),
                        score.lastSpeedPoints(),
                        score.lastAnswerMs(),
                        score.averageAnswerMs(),
                        guests.containsKey(score.userId())))
                .toList();
    }

    /** Les scores de tous les participants sur les {@code revealed} premières questions, du meilleur au moins bon. */
    private List<Score> scores(int revealed) {
        return participants.entrySet().stream()
                .map(participant -> score(participant.getKey(), participant.getValue(), revealed))
                .sorted(Comparator.comparingInt(Score::points).reversed())
                .toList();
    }

    /** Le rang de chacun, pour des scores déjà triés : les ex æquo partagent le leur. */
    private static Map<UUID, Integer> ranks(List<Score> sorted) {
        Map<UUID, Integer> ranks = new HashMap<>();
        int rank = 0;
        for (int index = 0; index < sorted.size(); index++) {
            boolean tied = index > 0
                    && sorted.get(index - 1).points() == sorted.get(index).points();
            rank = tied ? rank : index + 1;
            ranks.put(sorted.get(index).userId(), rank);
        }
        return ranks;
    }

    /** Les points d'un participant sur les {@code revealed} premières questions. */
    private Score score(UUID userId, Seat seat, int revealed) {
        int points = 0;
        int correct = 0;
        int last = 0;
        int lastSpeed = 0;
        Long lastAnswerMs = null;
        long answerMs = 0;
        int answered = 0;
        for (int index = 0; index < revealed; index++) {
            Answer answer = answers.get(index).get(userId);
            if (answer == null) {
                last = 0;
                lastSpeed = 0;
                lastAnswerMs = null;
                continue;
            }
            Duration taken = Duration.between(askedAt.get(index), answer.answeredAt());
            Duration allowed = requireTiming().question();
            last = LiveScoring.points(answer.correct(), taken, allowed);
            lastSpeed = LiveScoring.speedBonus(answer.correct(), taken, allowed);
            lastAnswerMs = taken.toMillis();
            points += last;
            correct += answer.correct() ? 1 : 0;
            answerMs += taken.toMillis();
            answered++;
        }
        Long average = answered == 0 ? null : Long.valueOf(Math.round((double) answerMs / answered));
        return new Score(userId, seat, points, correct, last, lastSpeed, lastAnswerMs, average);
    }

    private @Nullable Round currentRound(Map<UUID, Answer> current) {
        if (round < 0) {
            return null;
        }
        LiveQuestion question = questions.get(round);
        int correct = (int) current.values().stream().filter(Answer::correct).count();
        List<Integer> choiceCounts = IntStream.range(0, question.choices().size())
                .map(choice -> (int) current.values().stream()
                        .filter(answer -> answer.selected().contains(choice))
                        .count())
                .boxed()
                .toList();
        return new Round(round, questions.size(), question, phaseEndsAt, current.size(), correct, choiceCounts);
    }

    private void ask(int index, Instant now) {
        round = index;
        answers.add(new HashMap<>());
        askedAt.add(now);
        status = LiveGameStatus.QUESTION;
        phaseEndsAt = now.plus(requireTiming().question());
    }

    private void reveal(Instant now) {
        status = LiveGameStatus.REVEAL;
        phaseEndsAt = now.plus(requireTiming().reveal());
    }

    private void revealIfEveryoneAnswered(Instant now) {
        if (status == LiveGameStatus.QUESTION
                && !players.isEmpty()
                && answers.get(round).keySet().containsAll(players.keySet())) {
            reveal(now);
        }
    }

    private LiveTiming requireTiming() {
        LiveTiming rhythm = timing;
        if (rhythm == null) {
            throw new IllegalStateException("La partie " + id + " n'a pas démarré");
        }
        return rhythm;
    }

    /** Ce qu'un joueur montre de lui dans la partie : son pseudo et la couleur de sa pastille. */
    public record Seat(String displayName, PlayerColor color) {}

    /**
     * Ce qui prouve qu'une place est celle d'un invité (ADR 0082).
     *
     * @param tokenDigest l'empreinte de son jeton ; le jeton lui-même n'est gardé nulle part
     * @param expiresAt l'instant où le jeton cesse de valoir, même si la partie est encore là
     */
    private record GuestPass(String tokenDigest, Instant expiresAt) {}

    /** @param connections les connexions ouvertes du joueur (onglets, appareils) */
    private record Player(UUID userId, Seat seat, Instant joinedAt, int connections) {

        Player withConnections(int count) {
            return new Player(userId, seat, joinedAt, count);
        }
    }

    /** La réponse d'un joueur à une question ; son instant mesure la rapidité. */
    private record Answer(Set<Integer> selected, boolean correct, Instant answeredAt) {}

    private record Score(
            UUID userId,
            Seat seat,
            int points,
            int correct,
            int lastPoints,
            int lastSpeedPoints,
            @Nullable Long lastAnswerMs,
            @Nullable Long averageAnswerMs) {}

    /**
     * @param groupId le groupe de la partie ; {@code null} pour une partie à code
     * @param subjectSlug le sujet de la partie, ou le premier si elle en mêle plusieurs
     * @param players les joueurs connectés, dans l'ordre d'arrivée ; un hôte qui présente n'en est pas
     * @param round la question en cours, ou la dernière posée ; absente en salle d'attente
     * @param subjectSlugs tous les sujets de la partie
     * @param code le code d'une partie à code, tant qu'il vaut : en salle d'attente
     * @param settings les réglages d'une partie à code ; {@code null} pour une partie de groupe
     * @param rematchGameId la partie ouverte pour rejouer avec les mêmes joueurs, s'il y en a une
     */
    public record Snapshot(
            UUID id,
            @Nullable UUID groupId,
            String subjectSlug,
            UUID hostId,
            Instant createdAt,
            LiveGameStatus status,
            List<PlayerView> players,
            @Nullable Round round,
            List<Standing> standings,
            List<String> subjectSlugs,
            @Nullable GameCode code,
            @Nullable CodeGameSettings settings,
            @Nullable UUID rematchGameId) {

        public Snapshot {
            players = List.copyOf(players);
            standings = List.copyOf(standings);
            subjectSlugs = List.copyOf(subjectSlugs);
        }
    }

    /**
     * Une ligne du classement : un participant, présent ou parti.
     *
     * @param lastPoints les points gagnés à la dernière question corrigée
     * @param previousRank sa place avant la dernière question corrigée, pour dire s'il monte ou descend ; {@code null}
     *     tant qu'il n'y a pas eu deux corrections, et pour un classement relu depuis la base
     * @param lastSpeedPoints la part de la rapidité dans {@code lastPoints}
     * @param lastAnswerMs le temps mis à répondre à la dernière question corrigée ; {@code null} sans réponse
     * @param averageAnswerMs son temps moyen par réponse donnée ; {@code null} s'il n'a répondu à rien
     * @param guest vrai pour un invité, sans compte (ADR 0082) : {@code userId} ne désigne alors que sa place
     */
    public record Standing(
            int rank,
            UUID userId,
            String displayName,
            int score,
            int correctCount,
            int lastPoints,
            PlayerColor color,
            @Nullable Integer previousRank,
            int lastSpeedPoints,
            @Nullable Long lastAnswerMs,
            @Nullable Long averageAnswerMs,
            boolean guest) {

        /** La ligne d'un joueur qui a un compte. */
        public Standing(
                int rank,
                UUID userId,
                String displayName,
                int score,
                int correctCount,
                int lastPoints,
                PlayerColor color,
                @Nullable Integer previousRank,
                int lastSpeedPoints,
                @Nullable Long lastAnswerMs,
                @Nullable Long averageAnswerMs) {
            this(
                    rank,
                    userId,
                    displayName,
                    score,
                    correctCount,
                    lastPoints,
                    color,
                    previousRank,
                    lastSpeedPoints,
                    lastAnswerMs,
                    averageAnswerMs,
                    false);
        }

        /** La même ligne, sous un autre nom. */
        public Standing named(String name) {
            return new Standing(
                    rank,
                    userId,
                    name,
                    score,
                    correctCount,
                    lastPoints,
                    color,
                    previousRank,
                    lastSpeedPoints,
                    lastAnswerMs,
                    averageAnswerMs,
                    guest);
        }
    }

    /**
     * @param answered vrai s'il a répondu à la question en cours
     * @param guest vrai pour un invité, sans compte (ADR 0082)
     */
    public record PlayerView(
            UUID userId, String displayName, boolean host, boolean answered, PlayerColor color, boolean guest) {

        /** Un joueur qui a un compte. */
        public PlayerView(UUID userId, String displayName, boolean host, boolean answered, PlayerColor color) {
            this(userId, displayName, host, answered, color, false);
        }

        /** Un joueur d'une partie de groupe : il n'a pas choisi de couleur. */
        public PlayerView(UUID userId, String displayName, boolean host, boolean answered) {
            this(userId, displayName, host, answered, PlayerColor.DEFAULT);
        }
    }

    /**
     * @param index la position de la question, à partir de 0
     * @param endsAt la fin du chrono (question) ou de la correction (avant la suivante) ; absente une fois la partie
     *     finie
     * @param correctCount les bonnes réponses ; à ne montrer qu'à la correction
     * @param choiceCounts pour chaque choix, les joueurs qui l'ont coché ; à ne montrer qu'à la correction
     */
    public record Round(
            int index,
            int total,
            LiveQuestion question,
            @Nullable Instant endsAt,
            int answeredCount,
            int correctCount,
            List<Integer> choiceCounts) {

        public Round {
            choiceCounts = List.copyOf(choiceCounts);
        }
    }
}
