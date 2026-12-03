package com.recallio.live.application;

import java.util.UUID;

/**
 * Un invité reconnu à son jeton (ADR 0082) : sa place, dans sa partie, et rien d'autre. Seul
 * {@link GuestPlayService#guest} en construit un pour une requête : l'avoir en main, c'est avoir présenté le bon jeton.
 *
 * @param id l'identifiant de sa place ; tiré pour la partie, il ne désigne aucun compte
 * @param gameId la seule partie où il vaut
 */
public record GuestRef(UUID id, UUID gameId) {}
