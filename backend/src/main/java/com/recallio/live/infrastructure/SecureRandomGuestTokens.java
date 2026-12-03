package com.recallio.live.infrastructure;

import com.recallio.live.domain.GuestToken;
import com.recallio.live.domain.GuestTokens;
import jakarta.enterprise.context.ApplicationScoped;
import java.security.SecureRandom;

/** Les jetons des invités, tirés par {@link SecureRandom} : 256 bits que rien ne permet de deviner (ADR 0082). */
@ApplicationScoped
public class SecureRandomGuestTokens implements GuestTokens {

    private final SecureRandom random = new SecureRandom();

    @Override
    public GuestToken next() {
        byte[] secret = new byte[GuestToken.SECRET_BYTES];
        random.nextBytes(secret);
        return GuestToken.of(secret);
    }
}
