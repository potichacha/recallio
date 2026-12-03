package com.recallio.platform.domain;

/**
 * Les fonctionnalités dont la page « Bêta » des admins mesure l'usage (ADR 0076). Le nom sort dans l'API : ne pas
 * renommer une valeur existante.
 *
 * <p>Une fonctionnalité est <em>datée</em> quand sa table garde l'instant de chaque usage : on compte alors les comptes
 * qui l'ont utilisée sur la période. Les autres sont des états sans histoire (un rappel accepté, un profil rendu
 * public) : on ne peut compter que les comptes qui les ont à ce jour.
 */
public enum UsageFeature {
    /** Une carte révisée. */
    REVIEW(true),
    /** Une notion validée dans le Tour. */
    TOUR(true),
    /** Un exercice de code rendu en révision. */
    CODING_EXERCISE(true),
    /** Un examen blanc commencé. */
    MOCK_EXAM(true),
    /** Une réponse à un défi du jour. */
    DAILY_CHALLENGE(true),
    /** Un duel classé ouvert ou rejoint. */
    RANKED_DUEL(true),
    /** Une partie live d'un groupe jouée jusqu'au bout. */
    LIVE_GAME(true),
    /** Une partie à code jouée jusqu'au bout (ADR 0080). */
    CODE_GAME(true),
    /**
     * Une place prise sans compte dans une partie à code jouée jusqu'au bout (ADR 0082). Ce sont des invités, pas des
     * comptes : ils se comptent par place, et n'entrent pas dans les comptes actifs.
     */
    GUEST_PLAY(true, false),
    /** Une carte d'un défi de groupe reçue. */
    GROUP_CHALLENGE(true),
    /** Une quête du jour ou de la semaine terminée. */
    QUEST(true),
    /** Un test de niveau dont au moins un domaine est réussi. */
    LEVEL_CHECK(true),
    /** Une réponse corrigée en révision intensive (ADR 0078). */
    INTENSIVE_DRILL(true),
    /** Un code d'accès utilisé (ADR 0079). */
    ACCESS_CODE(true),
    /** Une quête à deux acceptée (ADR 0081). */
    DUO_QUEST(true),
    /** Une date d'entretien fixée pour un sujet. */
    INTERVIEW_COUNTDOWN(false),
    /** Les rappels acceptés sur au moins un appareil. */
    REMINDERS(false),
    /** Un profil rendu public. */
    PUBLIC_PROFILE(false),
    /** L'appartenance à au moins un groupe. */
    GROUP(false),
    /** Le droit « Plus » en cours (ADR 0079). */
    PLUS(false),
    /** Au moins un ami (ADR 0081). */
    FRIENDS(false);

    private final boolean dated;
    private final boolean byAccount;

    UsageFeature(boolean dated) {
        this(dated, true);
    }

    UsageFeature(boolean dated, boolean byAccount) {
        this.dated = dated;
        this.byAccount = byAccount;
    }

    /** Vrai si l'usage se borne à une période ; faux s'il ne se compte qu'à ce jour. */
    public boolean isDated() {
        return dated;
    }

    /**
     * Vrai si l'on compte des comptes ; faux si l'on compte des visiteurs sans compte, dont les identifiants ne
     * désignent personne.
     */
    public boolean isByAccount() {
        return byAccount;
    }
}
