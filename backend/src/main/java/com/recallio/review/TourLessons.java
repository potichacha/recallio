package com.recallio.review;

import java.time.Instant;
import java.util.UUID;

/**
 * API publique du module review (ADR 0001, ADR 0081) : les leçons qu'un utilisateur a terminées, c'est-à-dire les
 * notions qu'il a validées dans le Tour (ADR 0077), pour la quête à deux des amis.
 */
public interface TourLessons {

    /** Les notions du Tour que l'utilisateur a validées pour la première fois de {@code from} inclus à {@code to} exclu. */
    long validatedBetween(UUID userId, Instant from, Instant to);
}
