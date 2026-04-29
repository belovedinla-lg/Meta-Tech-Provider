package com.smartx.metaprovider.flowengine;

import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import net.jqwik.api.*;
import net.jqwik.api.constraints.IntRange;
import org.mockito.ArgumentCaptor;

import java.util.*;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Feature: meta-whatsapp-tech-provider, Property 6: INACTIVE Workflows Are Never Evaluated
 *
 * For any incoming messages event processed by the Flow Engine, the set of workflows
 * evaluated must contain only workflows where is_active = true and waba_id matches
 * the event's recipient WABA ID. No INACTIVE workflow must ever be triggered.
 *
 * Validates: Requirements 14.5, 15.1
 */
class FlowEngineTest {

    // Property 6: INACTIVE Workflows Are Never Evaluated
    @Property(tries = 100)
    void inactiveWorkflowsAreNeverEvaluated(
            @ForAll @IntRange(min = 0, max = 5) int activeCount,
            @ForAll @IntRange(min = 1, max = 5) int inactiveCount) {

        // Arrange mocks
        WorkflowRepository workflowRepository = mock(WorkflowRepository.class);
        WebhookEventRepository webhookEventRepository = mock(WebhookEventRepository.class);
        TriggerEvaluator triggerEvaluator = mock(TriggerEvaluator.class);
        ActionExecutor actionExecutor = mock(ActionExecutor.class);

        String wabaId = "waba-" + UUID.randomUUID();

        // Build active workflows
        List<Workflow> activeWorkflows = buildWorkflows(wabaId, activeCount, true);
        // Build inactive workflows
        List<Workflow> inactiveWorkflows = buildWorkflows(wabaId, inactiveCount, false);

        // Repository returns only active workflows when queried with isActive=true
        when(workflowRepository.findByWabaIdAndIsActive(wabaId, true))
                .thenReturn(activeWorkflows);

        // TriggerEvaluator always returns true for active workflows (worst case — all match)
        when(triggerEvaluator.evaluate(any(Workflow.class), any(WebhookEvent.class)))
                .thenReturn(true);

        // WebhookEventRepository.save returns the event unchanged
        when(webhookEventRepository.save(any(WebhookEvent.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        FlowEngine flowEngine = new FlowEngine(
                workflowRepository, webhookEventRepository, triggerEvaluator, actionExecutor);

        WebhookEvent event = buildMessagesEvent(wabaId);

        // Act
        flowEngine.process(event);

        // Assert: ActionExecutor.execute was called at most activeCount times
        ArgumentCaptor<UUID> workflowIdCaptor = ArgumentCaptor.forClass(UUID.class);
        verify(actionExecutor, atMost(activeCount))
                .execute(workflowIdCaptor.capture(), any(), any());

        // Collect IDs of inactive workflows
        Set<UUID> inactiveIds = inactiveWorkflows.stream()
                .map(Workflow::getId)
                .collect(Collectors.toSet());

        // Assert: ActionExecutor was NEVER called with an inactive workflow ID
        for (UUID calledId : workflowIdCaptor.getAllValues()) {
            assertThat(inactiveIds)
                    .as("ActionExecutor must never be called for INACTIVE workflow id=%s", calledId)
                    .doesNotContain(calledId);
        }

        // Assert: repository was queried only for active workflows (isActive=true)
        verify(workflowRepository, times(1))
                .findByWabaIdAndIsActive(wabaId, true);
        verify(workflowRepository, never())
                .findByWabaIdAndIsActive(wabaId, false);
    }

    // Property 6b: With all-inactive mixed set, ActionExecutor is never called at all
    @Property(tries = 100)
    void whenAllWorkflowsAreInactiveActionExecutorIsNeverCalled(
            @ForAll @IntRange(min = 1, max = 10) int inactiveCount) {

        WorkflowRepository workflowRepository = mock(WorkflowRepository.class);
        WebhookEventRepository webhookEventRepository = mock(WebhookEventRepository.class);
        TriggerEvaluator triggerEvaluator = mock(TriggerEvaluator.class);
        ActionExecutor actionExecutor = mock(ActionExecutor.class);

        String wabaId = "waba-all-inactive-" + UUID.randomUUID();

        // Repository returns empty list for active workflows (none are active)
        when(workflowRepository.findByWabaIdAndIsActive(wabaId, true))
                .thenReturn(Collections.emptyList());

        when(webhookEventRepository.save(any(WebhookEvent.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        FlowEngine flowEngine = new FlowEngine(
                workflowRepository, webhookEventRepository, triggerEvaluator, actionExecutor);

        WebhookEvent event = buildMessagesEvent(wabaId);

        flowEngine.process(event);

        // TriggerEvaluator must never be called — no active workflows to evaluate
        verify(triggerEvaluator, never()).evaluate(any(), any());
        // ActionExecutor must never be called
        verify(actionExecutor, never()).execute(any(), any(), any());
    }

    // Property 6c: Only active workflows whose trigger matches cause action execution
    @Property(tries = 100)
    void onlyActiveWorkflowsWithMatchingTriggerCauseExecution(
            @ForAll @IntRange(min = 1, max = 5) int activeCount,
            @ForAll @IntRange(min = 1, max = 5) int inactiveCount) {

        WorkflowRepository workflowRepository = mock(WorkflowRepository.class);
        WebhookEventRepository webhookEventRepository = mock(WebhookEventRepository.class);
        TriggerEvaluator triggerEvaluator = mock(TriggerEvaluator.class);
        ActionExecutor actionExecutor = mock(ActionExecutor.class);

        String wabaId = "waba-mixed-" + UUID.randomUUID();

        List<Workflow> activeWorkflows = buildWorkflows(wabaId, activeCount, true);
        List<Workflow> inactiveWorkflows = buildWorkflows(wabaId, inactiveCount, false);

        // Only active workflows returned by repository
        when(workflowRepository.findByWabaIdAndIsActive(wabaId, true))
                .thenReturn(activeWorkflows);

        // TriggerEvaluator returns false for all (no trigger matches)
        when(triggerEvaluator.evaluate(any(Workflow.class), any(WebhookEvent.class)))
                .thenReturn(false);

        when(webhookEventRepository.save(any(WebhookEvent.class)))
                .thenAnswer(inv -> inv.getArgument(0));

        FlowEngine flowEngine = new FlowEngine(
                workflowRepository, webhookEventRepository, triggerEvaluator, actionExecutor);

        WebhookEvent event = buildMessagesEvent(wabaId);

        flowEngine.process(event);

        // TriggerEvaluator called only for active workflows
        verify(triggerEvaluator, times(activeCount)).evaluate(any(), any());

        // ActionExecutor never called since no trigger matched
        verify(actionExecutor, never()).execute(any(), any(), any());

        // Inactive workflow IDs never passed to TriggerEvaluator
        Set<UUID> inactiveIds = inactiveWorkflows.stream()
                .map(Workflow::getId)
                .collect(Collectors.toSet());

        ArgumentCaptor<Workflow> workflowCaptor = ArgumentCaptor.forClass(Workflow.class);
        verify(triggerEvaluator, atMost(activeCount)).evaluate(workflowCaptor.capture(), any());

        for (Workflow evaluated : workflowCaptor.getAllValues()) {
            assertThat(inactiveIds)
                    .as("TriggerEvaluator must never be called for INACTIVE workflow id=%s",
                            evaluated.getId())
                    .doesNotContain(evaluated.getId());
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private List<Workflow> buildWorkflows(String wabaId, int count, boolean active) {
        List<Workflow> workflows = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            workflows.add(Workflow.builder()
                    .id(UUID.randomUUID())
                    .wabaId(wabaId)
                    .name((active ? "Active" : "Inactive") + "-" + i)
                    .triggerType(TriggerType.MESSAGE_RECEIVED)
                    .triggerConfig(Map.of())
                    .actions(List.of(Map.of("type", "SEND_TEXT_MESSAGE", "text", "Hi")))
                    .isActive(active)
                    .build());
        }
        return workflows;
    }

    private WebhookEvent buildMessagesEvent(String wabaId) {
        return WebhookEvent.builder()
                .id(UUID.randomUUID())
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
                .build();
    }
}
