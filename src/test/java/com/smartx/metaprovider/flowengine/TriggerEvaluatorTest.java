package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.*;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Feature: meta-whatsapp-tech-provider, Property 7: KEYWORD_MATCH Is Case-Insensitive
 * Validates: Requirements 15.2
 *
 * For any KEYWORD_MATCH workflow with keyword K and any inbound message body M,
 * the trigger must fire if and only if K.trim().equalsIgnoreCase(M.trim()).
 */
class TriggerEvaluatorTest {

    private final TriggerEvaluator evaluator = new TriggerEvaluator(new ObjectMapper());

    // Property 7: KEYWORD_MATCH Is Case-Insensitive
    // evaluate returns true iff keyword.trim().equalsIgnoreCase(messageBody.trim())
    @Property(tries = 100)
    void keywordMatchIsCaseInsensitive(
            @ForAll @StringLength(min = 1, max = 50) String keyword,
            @ForAll @StringLength(min = 1, max = 50) String messageBody) {

        Workflow workflow = buildKeywordWorkflow(keyword);
        WebhookEvent event = buildMessageEvent(messageBody);

        boolean result = evaluator.evaluate(workflow, event);
        boolean expected = keyword.trim().equalsIgnoreCase(messageBody.trim());

        assertThat(result)
                .as("evaluate('%s', '%s') should be %s (keyword.trim().equalsIgnoreCase(messageBody.trim()))",
                        keyword, messageBody, expected)
                .isEqualTo(expected);
    }

    // Exact match: when keyword equals messageBody (same string), evaluate must return true
    @Property(tries = 100)
    void exactMatchAlwaysReturnsTrue(
            @ForAll @NotBlank @StringLength(min = 1, max = 50) String word) {

        Workflow workflow = buildKeywordWorkflow(word);
        WebhookEvent event = buildMessageEvent(word);

        assertThat(evaluator.evaluate(workflow, event))
                .as("evaluate must return true when keyword equals messageBody ('%s')", word)
                .isTrue();
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private Workflow buildKeywordWorkflow(String keyword) {
        return Workflow.builder()
                .wabaId("waba-test")
                .name("KW Workflow")
                .triggerType(TriggerType.KEYWORD_MATCH)
                .triggerConfig(Map.of("keyword", keyword))
                .actions(List.of())
                .isActive(true)
                .build();
    }

    private WebhookEvent buildMessageEvent(String messageBody) {
        return WebhookEvent.builder()
                .wabaId("waba-test")
                .eventType("messages")
                .payload(Map.of(
                        "entry", List.of(Map.of(
                                "id", "waba-test",
                                "changes", List.of(Map.of(
                                        "value", Map.of(
                                                "metadata", Map.of("phone_number_id", "phone-123"),
                                                "messages", List.of(Map.of(
                                                        "from", "9999999999",
                                                        "text", Map.of("body", messageBody)
                                                ))
                                        )
                                ))
                        ))
                ))
                .processingStatus(WebhookProcessingStatus.RECEIVED)
                .build();
    }
}
