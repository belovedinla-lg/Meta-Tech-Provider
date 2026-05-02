package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.*;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.FlowRunRepository;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import net.jqwik.api.*;
import net.jqwik.api.constraints.IntRange;
import org.mockito.ArgumentCaptor;

import java.util.*;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/**
 * Property 6 (and friends): INACTIVE Workflows Are Never Evaluated.
 *
 * Validates: Requirements 14.5, 15.1
 */
class FlowEngineTest {

    @Property(tries = 100)
    void inactiveWorkflowsAreNeverEvaluated(
            @ForAll @IntRange(min = 0, max = 5) int activeCount,
            @ForAll @IntRange(min = 1, max = 5) int inactiveCount) {

        Mocks mocks = new Mocks();
        String wabaId = "waba-" + UUID.randomUUID();
        Conversation conv = stubConversation(mocks, wabaId);

        List<Workflow> activeWorkflows = buildWorkflows(wabaId, activeCount, true);
        List<Workflow> inactiveWorkflows = buildWorkflows(wabaId, inactiveCount, false);

        when(mocks.workflowRepository.findByWabaIdAndIsActive(wabaId, true)).thenReturn(activeWorkflows);
        when(mocks.triggerEvaluator.evaluate(any(Workflow.class), any(WebhookEvent.class))).thenReturn(true);
        when(mocks.webhookEventRepository.save(any(WebhookEvent.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mocks.flowRunRepository.findActiveByConversationId(any())).thenReturn(Optional.empty());
        when(mocks.flowRunRepository.save(any(FlowRun.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mocks.actionExecutor.newContext(any(), any(), any())).thenReturn(stubContext(conv));
        when(mocks.actionExecutor.executeSingle(any(), any(), any())).thenReturn(ActionResult.CONTINUE);

        FlowEngine flowEngine = mocks.build();
        WebhookEvent event = buildMessagesEvent(wabaId);

        flowEngine.process(event);

        // Engine starts at most one new run (first match wins).
        ArgumentCaptor<UUID> workflowIdCaptor = ArgumentCaptor.forClass(UUID.class);
        verify(mocks.actionExecutor, atMost(activeCount * activeCount))
                .executeSingle(workflowIdCaptor.capture(), any(), any());

        Set<UUID> inactiveIds = inactiveWorkflows.stream().map(Workflow::getId).collect(Collectors.toSet());
        for (UUID calledId : workflowIdCaptor.getAllValues()) {
            assertThat(inactiveIds)
                    .as("ActionExecutor must never be called for INACTIVE workflow id=%s", calledId)
                    .doesNotContain(calledId);
        }

        verify(mocks.workflowRepository, times(1)).findByWabaIdAndIsActive(wabaId, true);
        verify(mocks.workflowRepository, never()).findByWabaIdAndIsActive(wabaId, false);
    }

    @Property(tries = 100)
    void whenAllWorkflowsAreInactiveActionExecutorIsNeverCalled(
            @ForAll @IntRange(min = 1, max = 10) int inactiveCount) {

        Mocks mocks = new Mocks();
        String wabaId = "waba-all-inactive-" + UUID.randomUUID();
        stubConversation(mocks, wabaId);

        when(mocks.workflowRepository.findByWabaIdAndIsActive(wabaId, true)).thenReturn(Collections.emptyList());
        when(mocks.webhookEventRepository.save(any(WebhookEvent.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mocks.flowRunRepository.findActiveByConversationId(any())).thenReturn(Optional.empty());

        FlowEngine flowEngine = mocks.build();
        WebhookEvent event = buildMessagesEvent(wabaId);

        flowEngine.process(event);

        verify(mocks.triggerEvaluator, never()).evaluate(any(), any());
        verify(mocks.actionExecutor, never()).executeSingle(any(), any(), any());
    }

    @Property(tries = 100)
    void onlyActiveWorkflowsWithMatchingTriggerCauseExecution(
            @ForAll @IntRange(min = 1, max = 5) int activeCount,
            @ForAll @IntRange(min = 1, max = 5) int inactiveCount) {

        Mocks mocks = new Mocks();
        String wabaId = "waba-mixed-" + UUID.randomUUID();
        stubConversation(mocks, wabaId);

        List<Workflow> activeWorkflows = buildWorkflows(wabaId, activeCount, true);
        List<Workflow> inactiveWorkflows = buildWorkflows(wabaId, inactiveCount, false);

        when(mocks.workflowRepository.findByWabaIdAndIsActive(wabaId, true)).thenReturn(activeWorkflows);
        when(mocks.triggerEvaluator.evaluate(any(Workflow.class), any(WebhookEvent.class))).thenReturn(false);
        when(mocks.webhookEventRepository.save(any(WebhookEvent.class))).thenAnswer(inv -> inv.getArgument(0));
        when(mocks.flowRunRepository.findActiveByConversationId(any())).thenReturn(Optional.empty());

        FlowEngine flowEngine = mocks.build();
        WebhookEvent event = buildMessagesEvent(wabaId);

        flowEngine.process(event);

        verify(mocks.triggerEvaluator, times(activeCount)).evaluate(any(), any());
        verify(mocks.actionExecutor, never()).executeSingle(any(), any(), any());

        Set<UUID> inactiveIds = inactiveWorkflows.stream().map(Workflow::getId).collect(Collectors.toSet());
        ArgumentCaptor<Workflow> workflowCaptor = ArgumentCaptor.forClass(Workflow.class);
        verify(mocks.triggerEvaluator, atMost(activeCount)).evaluate(workflowCaptor.capture(), any());
        for (Workflow evaluated : workflowCaptor.getAllValues()) {
            assertThat(inactiveIds)
                    .as("TriggerEvaluator must never be called for INACTIVE workflow id=%s", evaluated.getId())
                    .doesNotContain(evaluated.getId());
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private static class Mocks {
        WorkflowRepository workflowRepository = mock(WorkflowRepository.class);
        WebhookEventRepository webhookEventRepository = mock(WebhookEventRepository.class);
        ConversationRepository conversationRepository = mock(ConversationRepository.class);
        FlowRunRepository flowRunRepository = mock(FlowRunRepository.class);
        TriggerEvaluator triggerEvaluator = mock(TriggerEvaluator.class);
        ActionExecutor actionExecutor = mock(ActionExecutor.class);
        ObjectMapper objectMapper = new ObjectMapper();

        FlowEngine build() {
            return new FlowEngine(workflowRepository, webhookEventRepository, conversationRepository,
                    flowRunRepository, triggerEvaluator, actionExecutor, objectMapper);
        }
    }

    private Conversation stubConversation(Mocks mocks, String wabaId) {
        Conversation conv = Conversation.builder()
                .id(UUID.randomUUID())
                .wabaId(wabaId)
                .contactPhone("9999999999")
                .build();
        when(mocks.conversationRepository.findByWabaIdAndContactPhone(eq(wabaId), eq("9999999999")))
                .thenReturn(Optional.of(conv));
        return conv;
    }

    private FlowRunContext stubContext(Conversation conv) {
        return new FlowRunContext(WebhookEvent.builder().build(), conv, "9999999999", "tok",
                new HashMap<>(), new ObjectMapper());
    }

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
