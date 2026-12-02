package com.recallio.live.infrastructure;

import com.recallio.live.domain.GameCode;
import com.recallio.live.domain.GameCodes;
import jakarta.enterprise.context.ApplicationScoped;
import java.security.SecureRandom;

/** Les codes des parties, tirés par {@link SecureRandom} : le suivant ne se déduit pas des précédents (ADR 0080). */
@ApplicationScoped
public class SecureRandomGameCodes implements GameCodes {

    private final SecureRandom random = new SecureRandom();

    @Override
    public GameCode next() {
        return GameCode.random(random);
    }
}
