package com.recallio.live.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class CodeGameSettingsTest {

    @Test
    void shouldKeepSubjectsInOrderWithoutDuplicates() {
        var settings = new CodeGameSettings(List.of("java", "go", "java"), 10, 20, true);

        assertThat(settings.subjectSlugs()).containsExactly("java", "go");
    }

    @Test
    void shouldRequireOneToFiveSubjects() {
        assertThatThrownBy(() -> settings(List.of(), 10, 20)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> settings(List.of("a", "b", "c", "d", "e", "f"), 10, 20))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatCode(() -> settings(List.of("a", "b", "c", "d", "e"), 10, 20)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource({"5, 10", "20, 60", "10, 20"})
    void shouldAcceptSettingsWithinTheirBounds(int questions, int seconds) {
        assertThatCode(() -> settings(List.of("java"), questions, seconds)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @CsvSource({"4, 20", "21, 20", "10, 9", "10, 61"})
    void shouldRefuseSettingsOutOfTheirBounds(int questions, int seconds) {
        assertThatThrownBy(() -> settings(List.of("java"), questions, seconds))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldHaveDefaultsWithinTheBounds() {
        assertThat(CodeGameSettings.DEFAULT_QUESTIONS)
                .isBetween(CodeGameSettings.MIN_QUESTIONS, CodeGameSettings.MAX_QUESTIONS);
        assertThat(CodeGameSettings.DEFAULT_QUESTION_SECONDS)
                .isBetween(CodeGameSettings.MIN_QUESTION_SECONDS, CodeGameSettings.MAX_QUESTION_SECONDS);
        assertThat(CodeGameSettings.DEFAULT_HOST_PLAYS).isTrue();
    }

    @Test
    void shouldMakeTheHostAPlayerWithoutChangingTheRest() {
        var presenting = new CodeGameSettings(List.of("java", "go"), 15, 30, false);

        assertThat(presenting.withHostPlaying()).isEqualTo(new CodeGameSettings(List.of("java", "go"), 15, 30, true));
    }

    private static CodeGameSettings settings(List<String> subjects, int questions, int seconds) {
        return new CodeGameSettings(subjects, questions, seconds, true);
    }
}
