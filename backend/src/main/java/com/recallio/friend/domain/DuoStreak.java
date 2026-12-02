package com.recallio.friend.domain;

import java.time.LocalDate;
import java.util.Set;

/**
 * La série à deux (ADR 0081) : les jours consécutifs où deux amis ont <em>tous les deux</em> tenu leur objectif du
 * jour, chacun dans son fuseau. Elle se recalcule à la lecture, à partir des jours tenus de chacun : rien n'est gardé.
 *
 * <p>Un jour du calendrier compte quand il est tenu par les deux. Un jour que l'un des deux n'a pas tenu casse la série
 * dès qu'il est fini pour lui ; tant qu'il ne l'est pas (c'est son aujourd'hui, ou pas encore son aujourd'hui dans son
 * fuseau), la série d'avant tient toujours. Un gel de streak (ADR 0036) ne compte pas : il protège la série de celui
 * qui l'a gagné, pas un jour que son ami a tenu seul.
 *
 * @param days les jours tenus à deux, sans interruption
 * @param meDoneToday vrai si j'ai tenu mon jour, celui de mon fuseau
 * @param friendDoneToday vrai si mon ami a tenu le sien, dans son fuseau
 */
public record DuoStreak(int days, boolean meDoneToday, boolean friendDoneToday) {

    public static DuoStreak of(Player me, Player friend) {
        LocalDate day = me.today().isAfter(friend.today()) ? me.today() : friend.today();
        int days = 0;
        while (true) {
            boolean mine = me.held(day);
            boolean theirs = friend.held(day);
            if (mine && theirs) {
                days++;
            } else if ((!mine && me.isOver(day)) || (!theirs && friend.isOver(day))) {
                break;
            }
            // Sinon le jour n'est pas fini pour celui qui ne l'a pas encore tenu : il ne compte pas, il ne casse rien.
            day = day.minusDays(1);
        }
        return new DuoStreak(days, me.held(me.today()), friend.held(friend.today()));
    }

    /**
     * @param heldDays les jours où il a atteint son objectif, dans son fuseau
     * @param today son aujourd'hui, dans ce même fuseau
     */
    public record Player(Set<LocalDate> heldDays, LocalDate today) {

        public Player {
            heldDays = Set.copyOf(heldDays);
        }

        boolean held(LocalDate day) {
            return heldDays.contains(day);
        }

        /** Un jour est fini quand il précède son aujourd'hui : il ne peut plus être tenu. */
        boolean isOver(LocalDate day) {
            return day.isBefore(today);
        }
    }
}
