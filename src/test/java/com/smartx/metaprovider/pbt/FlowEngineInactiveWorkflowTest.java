package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.flowengine.ActionExecutor;
import com.smartx.metaprovider.flowengine.FlowEngine;
import com.smartx.metaprovider.flowengine.FlowRunContext;
import com.smartx.metaprovider.flowengine.TriggerEvaluator;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import net.jqwik.api.*;
import net.jqwik.api.constraints.IntRange;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 6: INACTIVE Workflows Are Never Evaluated
 * Validates: Requirements 14.5, 15.1
 *
 * For any incoming messages event, the Flow Engine must only evaluate
 * ACTIVE workflows. INACTIVE workflows must never trigger action execution.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class FlowEngineInactiveWorkflowTest {

    @Autowired
    private FlowEngine flowEngine;

    @Autowired
    private WorkflowRepository workflowRepository;

    @Autowired
    private WebhookEventRepository webhookEventRepository;

    @MockBean
    private ActionExecutor actionExecutor;

    @Autowired
    private TriggerEvaluator triggerEvaluator;

    // Property 6: INACTIVE workflows are never evaluated by the Flow Engine
    @Property(tries = 30)
    void inactiveWorkflowsAreNeverExecuted(
            @ForAll @IntRange(min = 0, max = 5) int activeCount,
            @ForAll @IntRange(min = 1, max = 5) int inactiveCount) {

        String wabaId = "waba-inactive-" + System.nanoTime();

        // Seed active workflows
        List<Workflow> activeWorkflows = new ArrayList<>();
        for (int i = 0; i < activeCount; i++) {
            activeWorkflows.add(workflowRepository.save(Workflow.builder()
                    .wabaId(wabaId)
                    .name("Active-" + i)
                    .triggerType(TriggerType.MESSAGE_RECEIVED)
                    .triggerConfig(Map.of())
                    .actions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Hi")))
                    .isActive(true)
                    .build()));
        }

        // Seed inactive workflows
        List<Workflow> inactiveWorkflows = new ArrayList<>();
        for (int i = 0; i < inactiveCount; i++) {
            inactiveWorkflows.add(workflowRepository.save(Workflow.builder()
                    .wabaId(wabaId)
                    .name("Inactive-" + i)
                    .triggerType(TriggerType.MESSAGE_RECEIVED)
                    .triggerConfig(Map.of())
                    .actions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Should not send")))
                    .isActive(false)
                    .build()));
        }

        // Build a messages event
        WebhookEvent event = webhookEventRepository.save(WebhookEvent.builder()
                .wabaId(wabaId)
                .eventType("messages")
                .payload(Map.of(
                        "entry", List.of(Map.of(
                                "id", wabaId,
                                "changes", List.of(Map.of(
                                        "value", Map.of(
                                                "metadata", Map.of("phone_number_id", "phone-123"),
                                                "messages", List.of(Map.of(
                                                        "from", "9999999999",
                                                        "text", Map.of("body", "hello")
                                                ))
                                        )
                                ))
                        ))
                ))
                .processingStatus(WebhookProcessingStatus.RECEIVED)
                .build());

        // Act
        flowEngine.process(event);

        // Assert: ActionExecutor was called at most activeCount times (never for inactive)
        ArgumentCaptor<UUID> workflowIdCaptor = ArgumentCaptor.forClass(UUID.class);
        verify(actionExecutor, atMost(activeCount)).executeSingle(workflowIdCaptor.capture(), any(Map.class), any(FlowRunContext.class));

        Set<UUID> inactiveIds = new HashSet<>();
        inactiveWorkflows.forEach(w -> inactiveIds.add(w.getId()));

        for (UUID calledId : workflowIdCaptor.getAllValues()) {
            assertThat(inactiveIds)
                    .as("ActionExecutor must never be called for an INACTIVE workflow")
                    .doesNotContain(calledId);
        }

        // Cleanup
        webhookEventRepository.delete(event);
        workflowRepository.deleteAll(activeWorkflows);
        workflowRepository.deleteAll(inactiveWorkflows);
    }
}
