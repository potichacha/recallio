package com.recallio.friend.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * La ligue de la semaine (ADR 0081) : mes amis et moi, classés sur les <strong>jours tenus</strong> de la semaine, de 0
 * à 7, et sur rien d'autre (CLAUDE.md, section 2.4 ; ADR 0077). Ni l'XP ni le nombre de cartes ne départagent : deux
 * joueurs au même nombre de jours partagent leur rang (1, 2, 2, 4). Ni promotion ni relégation.
 */
public final class FriendLeague {

    /** Entre ex æquo, l'ordre d'affichage est celui des noms : il ne dit rien de qui a fait le plus. */
    private static final Comparator<Player> DISPLAY_ORDER = Comparator.comparingInt(Player::heldDays)
            .reversed()
            .thenComparing(player -> player.displayName().toLowerCase(Locale.ROOT))
            .thenComparing(Player::userId);

    private FriendLeague() {}

    /** Du premier au dernier. */
    public static List<Standing> rank(List<Player> players) {
        List<Player> sorted = players.stream().sorted(DISPLAY_ORDER).toList();
        List<Standing> standings = new ArrayList<>(sorted.size());
        for (int index = 0; index < sorted.size(); index++) {
            Player player = sorted.get(index);
            boolean tied = index > 0 && sorted.get(index - 1).heldDays() == player.heldDays();
            int rank = tied ? standings.get(index - 1).rank() : index + 1;
            standings.add(new Standing(rank, player));
        }
        return List.copyOf(standings);
    }

    /** @param week du lundi au dimanche, vrai pour chaque jour où il a tenu son objectif */
    public record Player(UUID userId, String displayName, List<Boolean> week) {

        public Player {
            week = List.copyOf(week);
        }

        /** Les jours tenus de la semaine. */
        public int heldDays() {
            return (int) week.stream().filter(Boolean::booleanValue).count();
        }
    }

    public record Standing(int rank, Player player) {}
}
