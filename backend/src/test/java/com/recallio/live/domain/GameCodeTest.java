package com.recallio.live.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.HashSet;
import java.util.Random;
import java.util.Set;
import java.util.random.RandomGenerator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class GameCodeTest {

    @ParameterizedTest
    @ValueSource(strings = {"483921", "483 921", " 483-921 ", "48 39 21", "483 921", "483–921"})
    void shouldReadACodeWhateverItsSpacesAndDashes(String typed) {
        assertThat(GameCode.parse(typed)).contains(new GameCode("483921"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "48392", "4839210", "48392a", "abcdef", "４８３９２１", "483.921"})
    void shouldNotReadWhatIsNotSixDigits(String typed) {
        assertThat(GameCode.parse(typed)).isEmpty();
    }

    @Test
    void shouldRefuseToBuildAMalformedCode() {
        assertThatThrownBy(() -> new GameCode("12345")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new GameCode("12345x")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldKeepLeadingZerosWhenDrawingACode() {
        RandomGenerator alwaysSeven = new Random() {
            @Override
            public int nextInt(int bound) {
                return 7;
            }
        };

        assertThat(GameCode.random(alwaysSeven).value()).isEqualTo("000007");
    }

    @Test
    void shouldDrawWellFormedCodesAcrossTheWholeSpace() {
        Random random = new Random(42);
        Set<String> drawn = new HashSet<>();
        for (int draw = 0; draw < 1_000; draw++) {
            String value = GameCode.random(random).value();
            assertThat(value).matches("\\d{6}");
            drawn.add(value);
        }

        // Mille tirages dans un million : presque aucun doublon, et des codes dans toutes les centaines de mille.
        assertThat(drawn).hasSizeGreaterThan(990);
        assertThat(drawn.stream().map(value -> value.charAt(0)).distinct()).hasSize(10);
    }
}
