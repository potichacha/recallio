package com.recallio.user;

import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** API publique du module user (ADR 0001) : retrouver un profil public par son adresse (ADR 0043). */
public interface PublicProfiles {

    /**
     * @param handle l'adresse du profil, telle qu'écrite dans l'URL
     * @return vide si personne n'a cette adresse, ou si son profil est privé : les deux cas se confondent
     */
    Optional<PublicUser> visible(String handle);

    /**
     * Parmi ces utilisateurs, ceux dont le profil est public, avec ce qu'ils publient : pour nommer les lignes d'un
     * classement sans rien dire des autres. Un utilisateur au profil privé, ou inconnu, est absent du résultat.
     */
    Map<UUID, PublicIdentity> visibleAmong(Collection<UUID> userIds);

    /** Ce qu'un profil public publie de son titulaire : son adresse ({@code /u/<adresse>}) et son nom affiché. */
    record PublicIdentity(String handle, String displayName) {}

    /**
     * Un utilisateur dont le profil est public.
     *
     * @param user pour lire sa progression ; son identifiant et son fuseau ne sont pas publiés
     */
    record PublicUser(UserRef user, String handle, String displayName) {}
}
