package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.flowengine.TriggerEvaluator;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 7: KEYWORD_MATCH Is Case-Insensitive
 * Validates: Requirements 15.2
 *
 * For any KEYWORD_MATCH workflow with keyword K and any inbound message body M,
 * the trigger must fire if and only if lowercase(K.trim()) == lowercase(M.trim()).
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class TriggerEvaluatorTest {

    @Autowired
    private TriggerEvaluator triggerEvaluator;

    // Property 7a: Matching keyword (same content, any case) always fires
    @Property(tries = 200)
    void keywordMatchIsCaseInsensitiveWhenEqual(
            @ForAll @NotBlank @StringLength(min = 1, max = 30) String keyword) {

        // Generate case variants of the same keyword
        String upperKeyword = keyword.toUpperCase();
        String lowerMessage = keyword.toLowerCase();

        Workflow workflow = buildKeywordWorkflow(upperKeyword);
        WebhookEvent event = buildMessageEvent(lowerMessage);

        boolean result = triggerEvaluator.evaluate(workflow, event);

        assertThat(result)
                .as("KEYWORD_MATCH must fire when keyword='%s' and message='%s' (case-insensitive match)",
                        upperKeyword, lowerMessage)
                .isTrue();
    }

    // Property 7b: Non-matching keyword never fires
    @Property(tries = 200)
    void keywordMatchDoesNotFireForDifferentContent(
            @ForAll @NotBlank @StringLength(min = 2, max = 20) String keyword,
            @ForAll @NotBlank @StringLength(min = 2, max = 20) String messageBody) {

        // Only test cases where they genuinely differ
        Assume.that(!keyword.trim().equalsIgnoreCase(messageBody.trim()));

        Workflow workflow = buildKeywordWorkflow(keyword);
        WebhookEvent event = buildMessageEvent(messageBody);

        boolean result = triggerEvaluator.evaluate(workflow, event);

        assertThat(result)
                .as("KEYWORD_MATCH must NOT fire when keyword='%s' and message='%s' differ", keyword, messageBody)
                .isFalse();
    }

    // Property 7c: Exact same string always matches regardless of case
    @Property(tries = 100)
    void sameStringAlwaysMatchesRegardlessOfCase(
            @ForAll @NotBlank @StringLength(min = 1, max = 20) String word) {

        // Test all case combinations
        String[] variants = {
                word.toLowerCase(),
                word.toUpperCase(),
                word
        };

        for (String kwVariant : variants) {
            for (String msgVariant : variants) {
                Workflow workflow = buildKeywordWorkflow(kwVariant);
                WebhookEvent event = buildMessageEvent(msgVariant);

                boolean result = triggerEvaluator.evaluate(workflow, event);
                assertThat(result)
                        .as("Same word '%s' must always match regardless of case (kw='%s', msg='%s')",
                                word, kwVariant, msgVariant)
                        .isTrue();
            }
        }
    }

    // Property 7d: MESSAGE_RECEIVED trigger always fires for messages events
    @Property(tries = 50)
    void messageReceivedTriggerAlwaysFiresForMessagesEvent(
            @ForAll @NotBlank @StringLength(min = 1, max = 100) String anyMessage) {

        Workflow workflow = Workflow.builder()
                .wabaId("waba-test")
                .name("MR Workflow")
                .triggerType(TriggerType.MESSAGE_RECEIVED)
                .triggerConfig(Map.of())
                .actions(List.of())
                .isActive(true)
                .build();

        WebhookEvent event = buildMessageEvent(anyMessage);
        event.setEventType("messages");

        assertThat(triggerEvaluator.evaluate(workflow, event)).isTrue();
    }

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
