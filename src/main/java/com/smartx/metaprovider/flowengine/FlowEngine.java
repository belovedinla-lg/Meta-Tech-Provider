package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.FlowRun;
import com.smartx.metaprovider.domain.FlowRunStatus;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
import com.smartx.metaprovider.domain.Workflow;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.FlowRunRepository;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Stateful flow engine.
 *
 *  - On each inbound message, check whether the conversation has a flow run that
 *    is WAITING_FOR_INPUT. If yes, capture the message body into the awaited
 *    variable and resume from the next step.
 *  - Otherwise, evaluate active workflows for matching triggers. The first match
 *    starts a new run (any prior in-flight run is marked ABANDONED). The new run
 *    executes step-by-step; an askQuestion step pauses the run until the next
 *    inbound message arrives.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FlowEngine {

    private static final long FLOW_RUN_TTL_HOURS = 24;

    private final WorkflowRepository workflowRepository;
    private final WebhookEventRepository webhookEventRepository;
    private final ConversationRepository conversationRepository;
    private final FlowRunRepository flowRunRepository;
    private final TriggerEvaluator triggerEvaluator;
    private final ActionExecutor actionExecutor;
    private final ObjectMapper objectMapper;

    @Transactional
    public void process(WebhookEvent event) {
        try {
            String contactPhone = extractSenderPhone(event);
            String wabaId = event.getWabaId();
            Optional<Conversation> convOpt = (contactPhone == null || wabaId == null)
                    ? Optional.empty()
                    : conversationRepository.findByWabaIdAndContactPhone(wabaId, contactPhone);

            if (convOpt.isPresent()) {
                Conversation conv = convOpt.get();
                Optional<FlowRun> waiting = flowRunRepository.findActiveByConversationId(conv.getId())
                        .filter(r -> r.getStatus() == FlowRunStatus.WAITING_FOR_INPUT);
                if (waiting.isPresent()) {
                    captureAnswerAndResume(waiting.get(), event);
                    finalize(event);
                    return;
                }
            }

            // Otherwise: try to start a new flow.
            List<Workflow> active = workflowRepository.findByWabaIdAndIsActive(wabaId, true);
            log.info("[FLOW_ENGINE] Processing event id={} wabaId={} activeWorkflows={}",
                    event.getId(), wabaId, active.size());
            for (Workflow workflow : active) {
                boolean matched = triggerEvaluator.evaluate(workflow, event);
                log.info("[FLOW_ENGINE] workflowId={} triggerType={} eventId={} matched={}",
                        workflow.getId(), workflow.getTriggerType(), event.getId(), matched);
                if (matched && convOpt.isPresent()) {
                    startNewRun(convOpt.get(), workflow, event);
                    break; // first match wins
                }
            }
        } finally {
            finalize(event);
        }
    }

    private void captureAnswerAndResume(FlowRun run, WebhookEvent event) {
        String answer = extractTextBody(event);
        if (run.getAwaitingVarName() != null && answer != null) {
            run.getCapturedVars().put(run.getAwaitingVarName(), answer);
        }
        run.setAwaitingVarName(null);
        run.setStatus(FlowRunStatus.RUNNING);
        run.setLastStepAt(Instant.now());
        run.setCurrentStepIndex(run.getCurrentStepIndex() + 1);
        flowRunRepository.save(run);

        log.info("[FLOW_ENGINE] Resuming flowRunId={} step={} capturedVars={}",
                run.getId(), run.getCurrentStepIndex(), run.getCapturedVars().keySet());
        runFromCurrentStep(run, event);
    }

    private void startNewRun(Conversation conv, Workflow workflow, WebhookEvent event) {
        // Abandon any existing run on this conversation so the unique partial index doesn't reject the insert.
        flowRunRepository.findActiveByConversationId(conv.getId()).ifPresent(old -> {
            old.setStatus(FlowRunStatus.ABANDONED);
            flowRunRepository.save(old);
        });

        FlowRun run = FlowRun.builder()
                .conversation(conv)
                .workflow(workflow)
                .currentStepIndex(0)
                .capturedVars(new HashMap<>())
                .status(FlowRunStatus.RUNNING)
                .lastStepAt(Instant.now())
                .expiresAt(Instant.now().plus(FLOW_RUN_TTL_HOURS, ChronoUnit.HOURS))
                .build();
        flowRunRepository.save(run);

        log.info("[FLOW_ENGINE] Starting flowRunId={} workflowId={}", run.getId(), workflow.getId());
        runFromCurrentStep(run, event);
    }

    /** Execute steps starting from {@code run.currentStepIndex} until pause or end. */
    private void runFromCurrentStep(FlowRun run, WebhookEvent event) {
        List<Map<String, Object>> actions = run.getWorkflow().getActions();
        if (actions == null) actions = List.of();

        FlowRunContext ctx = actionExecutor.newContext(event, run.getConversation(), run.getCapturedVars());

        while (run.getCurrentStepIndex() < actions.size()) {
            Map<String, Object> action = actions.get(run.getCurrentStepIndex());
            ActionResult result = actionExecutor.executeSingle(run.getWorkflow().getId(), action, ctx);

            if (result == ActionResult.PAUSE) {
                String varName = (String) action.get("variableName");
                run.setStatus(FlowRunStatus.WAITING_FOR_INPUT);
                run.setAwaitingVarName(varName);
                run.setLastStepAt(Instant.now());
                flowRunRepository.save(run);
                log.info("[FLOW_ENGINE] Pausing flowRunId={} at step={} awaitingVar={}",
                        run.getId(), run.getCurrentStepIndex(), varName);
                return;
            }
            run.setCurrentStepIndex(run.getCurrentStepIndex() + 1);
            run.setLastStepAt(Instant.now());
        }

        run.setStatus(FlowRunStatus.COMPLETED);
        flowRunRepository.save(run);
        log.info("[FLOW_ENGINE] Completed flowRunId={}", run.getId());
    }

    private void finalize(WebhookEvent event) {
        if (event.getProcessingStatus() == WebhookProcessingStatus.PROCESSED) return;
        event.setProcessingStatus(WebhookProcessingStatus.PROCESSED);
        event.setProcessedAt(Instant.now());
        webhookEventRepository.save(event);
    }

    private String extractSenderPhone(WebhookEvent event) {
        try {
            JsonNode node = objectMapper.valueToTree(event.getPayload());
            return node.path("entry").path(0)
                    .path("changes").path(0)
                    .path("value").path("messages").path(0)
                    .path("from").asText(null);
        } catch (Exception e) {
            return null;
        }
    }

    private String extractTextBody(WebhookEvent event) {
        try {
            JsonNode msg = objectMapper.valueToTree(event.getPayload())
                    .path("entry").path(0)
                    .path("changes").path(0)
                    .path("value").path("messages").path(0);
            String type = msg.path("type").asText("");
            return switch (type) {
                case "text" -> msg.path("text").path("body").asText(null);
                case "button" -> msg.path("button").path("text").asText(null);
                case "interactive" -> {
                    JsonNode interactive = msg.path("interactive");
                    String iType = interactive.path("type").asText("");
                    yield switch (iType) {
                        case "button_reply" -> interactive.path("button_reply").path("title").asText(null);
                        case "list_reply" -> interactive.path("list_reply").path("title").asText(null);
                        default -> null;
                    };
                }
                default -> null;
            };
        } catch (Exception e) {
            return null;
        }
    }
}
