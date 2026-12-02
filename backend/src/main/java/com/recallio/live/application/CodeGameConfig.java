package com.recallio.live.application;

import io.smallrye.config.ConfigMapping;
import io.smallrye.config.WithDefault;

/** Les limites des parties à code ({@code recallio.live.code-games.*}, ADR 0080). */
@ConfigMapping(prefix = "recallio.live.code-games")
public interface CodeGameConfig {

    /** Parties à code non finies qu'un même compte peut avoir ouvertes : de quoi se tromper, pas de quoi remplir l'instance. */
    @WithDefault("3")
    int maxHostedPerAccount();
}
