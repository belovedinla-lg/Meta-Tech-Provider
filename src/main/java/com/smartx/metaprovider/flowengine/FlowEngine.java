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
import org.springframework.scheduling.annotation.Scheduled;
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
            boolean anyMatched = false;
            for (Workflow workflow : active) {
                boolean matched = triggerEvaluator.evaluate(workflow, event);
                log.info("[FLOW_ENGINE] workflowId={} triggerType={} eventId={} matched={}",
                        workflow.getId(), workflow.getTriggerType(), event.getId(), matched);
                if (matched && convOpt.isPresent()) {
                    startNewRun(convOpt.get(), workflow, event);
                    anyMatched = true;
                    break; // first match wins
                }
            }

            // No flow matched — if the customer has a fallback configured and the bot
            // is still handling this conversation, send it so we don't go silent.
            if (!anyMatched && convOpt.isPresent() && contactPhone != null) {
                maybeSendFallback(convOpt.get(), event);
            }
        } finally {
            finalize(event);
        }
    }

    private void maybeSendFallback(Conversation conv, WebhookEvent event) {
        if (!conv.isBotHandling()) return;
        if (event.getCustomer() == null) return;
        Boolean enabled = event.getCustomer().getFallbackEnabled();
        String message = event.getCustomer().getFallbackMessage();
        if (enabled == null || !enabled) return;
        if (message == null || message.isBlank()) return;
        actionExecutor.sendFallbackText(event, message);
    }

    /**
     * Wakes up flow runs whose delayWait timer has elapsed and resumes them.
     * Resume is event-less (we synthesize a minimal WebhookEvent) since the
     * customer didn't say anything; the engine just continues from the next step.
     * Polls every 30 seconds — delays under that resolution are quantised.
     */
    @Scheduled(fixedDelay = 30_000)
    @Transactional
    public void resumeDelayedRuns() {
        var ready = flowRunRepository.findReadyToResume(Instant.now());
        if (ready.isEmpty()) return;
        log.info("[FLOW_ENGINE] Waking {} delayed flow run(s)", ready.size());
        for (FlowRun run : ready) {
            run.setStatus(FlowRunStatus.RUNNING);
            run.setResumeAt(null);
            // Advance past the delayWait step.
            List<Map<String, Object>> actions = nullSafe(run.getWorkflow().getActions());
            if (isGraph(actions) && run.getCurrentNodeId() != null) {
                Map<String, Object> action = findById(actions, run.getCurrentNodeId());
                run.setCurrentNodeId(action == null ? null : (String) action.get("nextId"));
            } else {
                run.setCurrentStepIndex(run.getCurrentStepIndex() + 1);
            }
            flowRunRepository.save(run);

            // Build a minimal event so the action executor has phone_number_id + sender.
            String runWabaId = run.getConversation().getWabaId();
            String runPhoneId = run.getConversation().getCustomer().getPhoneNumberId();
            String runFrom = run.getConversation().getContactPhone();
            Map<String, Object> messageEntry = Map.of(
                    "from", runFrom, "type", "text", "text", Map.of("body", ""));
            Map<String, Object> changeValue = Map.of(
                    "metadata", Map.of("phone_number_id", runPhoneId),
                    "messages", List.of(messageEntry));
            Map<String, Object> entry = Map.of(
                    "id", runWabaId,
                    "changes", List.of(Map.of("value", changeValue)));
            Map<String, Object> payload = Map.of("entry", List.of(entry));

            WebhookEvent synthetic = WebhookEvent.builder()
                    .id(java.util.UUID.randomUUID())
                    .wabaId(runWabaId)
                    .phoneNumberId(runPhoneId)
                    .payload(payload)
                    .build();
            try {
                runFromCurrentStep(run, synthetic);
            } catch (Exception e) {
                log.warn("[FLOW_ENGINE] resumeDelayedRuns failed for run={}: {}", run.getId(), e.getMessage());
                run.setStatus(FlowRunStatus.FAILED);
                flowRunRepository.save(run);
            }
        }
    }

    private void captureAnswerAndResume(FlowRun run, WebhookEvent event) {
        // If the paused step has shape expectations (button tap, list pick, location,
        // email/phone) and the user's reply doesn't fit, re-prompt with the flow's
        // fallback message and stay paused on the same step. The user gets another
        // shot without losing their place.
        List<Map<String, Object>> actions = nullSafe(run.getWorkflow().getActions());
        Map<String, Object> pausedAction = pausedAction(run, actions);
        if (pausedAction != null && !isValidAnswerForStep(pausedAction, event)) {
            String fallback = run.getWorkflow().getFallbackMessage();
            if (fallback != null && !fallback.isBlank()) {
                actionExecutor.sendFallbackText(event, fallback);
                run.setLastStepAt(Instant.now());
                flowRunRepository.save(run);
                log.info("[FLOW_ENGINE] Per-flow fallback fired for flowRunId={} step={}",
                        run.getId(), pausedAction.get("type"));
                return;
            }
            // No fallback configured — fall through to legacy behaviour (capture
            // whatever they sent and advance, lossy but predictable).
        }

        Object answer = extractAnswerValue(event);
        if (run.getAwaitingVarName() != null && answer != null) {
            run.getCapturedVars().put(run.getAwaitingVarName(), answer);
        }
        run.setAwaitingVarName(null);
        run.setStatus(FlowRunStatus.RUNNING);
        run.setLastStepAt(Instant.now());

        // Advance past the paused step. In graph mode that means following its
        // nextId pointer; in linear mode just bump the index. For interactive
        // (button/list) pauses the next node depends on which choice was tapped.
        if (isGraph(actions) && run.getCurrentNodeId() != null) {
            Map<String, Object> action = findById(actions, run.getCurrentNodeId());
            String nextId = nextIdForResume(action, event);
            run.setCurrentNodeId(nextId);
        } else {
            run.setCurrentStepIndex(run.getCurrentStepIndex() + 1);
        }
        flowRunRepository.save(run);

        log.info("[FLOW_ENGINE] Resuming flowRunId={} capturedVars={}",
                run.getId(), run.getCapturedVars().keySet());
        runFromCurrentStep(run, event);
    }

    private Map<String, Object> pausedAction(FlowRun run, List<Map<String, Object>> actions) {
        if (isGraph(actions)) {
            return run.getCurrentNodeId() == null ? null : findById(actions, run.getCurrentNodeId());
        }
        if (run.getCurrentStepIndex() < 0 || run.getCurrentStepIndex() >= actions.size()) return null;
        return actions.get(run.getCurrentStepIndex());
    }

    /**
     * Whether the inbound message satisfies the paused step's expected shape.
     *  - askQuestion        → anything (free-form)
     *  - buttonMessage      → interactive button_reply
     *  - listMessage        → interactive list_reply
     *  - locationPicker     → location message
     *  - captureEmailPhone  → text matching email or phone (per captureType)
     *  - anything else      → treat as valid (no shape constraint)
     */
    private boolean isValidAnswerForStep(Map<String, Object> action, WebhookEvent event) {
        String type = (String) action.get("type");
        if (type == null) return true;
        JsonNode msg = messageNode(event);
        String msgType = msg.path("type").asText("");
        return switch (type) {
            case "buttonMessage" -> "interactive".equals(msgType)
                    && "button_reply".equals(msg.path("interactive").path("type").asText(""));
            case "listMessage" -> "interactive".equals(msgType)
                    && "list_reply".equals(msg.path("interactive").path("type").asText(""));
            case "locationPicker" -> "location".equals(msgType);
            case "captureEmailPhone" -> {
                String body = extractTextBody(event);
                if (body == null || body.isBlank()) yield false;
                String captureType = ((String) action.getOrDefault("captureType", "details")).toLowerCase();
                yield switch (captureType) {
                    case "email" -> looksLikeEmail(body);
                    case "phone" -> looksLikePhone(body);
                    default -> looksLikeEmail(body) || looksLikePhone(body);
                };
            }
            default -> true;
        };
    }

    private static boolean looksLikeEmail(String s) {
        return s != null && s.matches("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");
    }

    private static boolean looksLikePhone(String s) {
        if (s == null) return false;
        String digits = s.replaceAll("[^0-9]", "");
        return digits.length() >= 7 && digits.length() <= 15;
    }

    private void startNewRun(Conversation conv, Workflow workflow, WebhookEvent event) {
        flowRunRepository.findActiveByConversationId(conv.getId()).ifPresent(old -> {
            old.setStatus(FlowRunStatus.ABANDONED);
            flowRunRepository.save(old);
        });

        List<Map<String, Object>> actions = nullSafe(workflow.getActions());

        // Seed built-in variables so templates can reference {{sender_phone}} etc.
        // Names are snake_case to match user expectations from the variable cheatsheet.
        HashMap<String, Object> initialVars = new HashMap<>();
        initialVars.put("sender_phone", conv.getContactPhone());
        initialVars.put("phone_number_id", event.getPhoneNumberId());
        initialVars.put("waba_id", event.getWabaId());

        FlowRun.FlowRunBuilder b = FlowRun.builder()
                .conversation(conv)
                .workflow(workflow)
                .currentStepIndex(0)
                .capturedVars(initialVars)
                .status(FlowRunStatus.RUNNING)
                .lastStepAt(Instant.now())
                .expiresAt(Instant.now().plus(FLOW_RUN_TTL_HOURS, ChronoUnit.HOURS));
        if (isGraph(actions)) {
            b.currentNodeId((String) actions.get(0).get("id"));
        }
        FlowRun run = b.build();
        flowRunRepository.save(run);

        log.info("[FLOW_ENGINE] Starting flowRunId={} workflowId={}", run.getId(), workflow.getId());
        runFromCurrentStep(run, event);
    }

    /** Drive the run from its current position until pause, completion, or a dead end. */
    private void runFromCurrentStep(FlowRun run, WebhookEvent event) {
        List<Map<String, Object>> actions = nullSafe(run.getWorkflow().getActions());
        FlowRunContext ctx = actionExecutor.newContext(event, run.getConversation(), run.getCapturedVars());
        boolean graphMode = isGraph(actions);

        // Cycle guard so a misconfigured loop can't spin forever.
        int safety = 100;

        while (safety-- > 0) {
            Map<String, Object> action;
            if (graphMode) {
                if (run.getCurrentNodeId() == null) break;
                action = findById(actions, run.getCurrentNodeId());
                if (action == null) break;
            } else {
                if (run.getCurrentStepIndex() >= actions.size()) break;
                action = actions.get(run.getCurrentStepIndex());
            }

            ActionResult result = actionExecutor.executeSingle(run.getWorkflow().getId(), action, ctx);

            if (result == ActionResult.PAUSE) {
                // delayWait stashes a resume time in capturedVars["__resume_at__"];
                // anything else is an awaiting-input pause (askQuestion / captureEmailPhone).
                Object resumeMarker = run.getCapturedVars().remove("__resume_at__");
                if (resumeMarker != null) {
                    Instant resumeAt;
                    try { resumeAt = Instant.parse(resumeMarker.toString()); }
                    catch (Exception e) { resumeAt = Instant.now(); }
                    run.setStatus(FlowRunStatus.WAITING_DELAY);
                    run.setResumeAt(resumeAt);
                    run.setAwaitingVarName(null);
                    log.info("[FLOW_ENGINE] Pausing (delay) flowRunId={} until {}", run.getId(), resumeAt);
                } else {
                    String varName = (String) action.get("variableName");
                    run.setStatus(FlowRunStatus.WAITING_FOR_INPUT);
                    run.setAwaitingVarName(varName);
                    log.info("[FLOW_ENGINE] Pausing flowRunId={} awaitingVar={}", run.getId(), varName);
                }
                run.setLastStepAt(Instant.now());
                flowRunRepository.save(run);
                return;
            }

            // Advance the cursor.
            if (graphMode) {
                String nextId = switch (result) {
                    case BRANCH_TRUE  -> (String) action.get("nextTrueId");
                    case BRANCH_FALSE -> (String) action.get("nextFalseId");
                    default           -> (String) action.get("nextId");
                };
                run.setCurrentNodeId(nextId);
            } else {
                run.setCurrentStepIndex(run.getCurrentStepIndex() + 1);
            }
            run.setLastStepAt(Instant.now());
        }

        run.setStatus(FlowRunStatus.COMPLETED);
        flowRunRepository.save(run);
        log.info("[FLOW_ENGINE] Completed flowRunId={}", run.getId());
    }

    private static boolean isGraph(List<Map<String, Object>> actions) {
        return !actions.isEmpty() && actions.get(0).get("id") != null;
    }

    private static Map<String, Object> findById(List<Map<String, Object>> actions, String id) {
        for (Map<String, Object> a : actions) {
            if (id.equals(a.get("id"))) return a;
        }
        return null;
    }

    private static List<Map<String, Object>> nullSafe(List<Map<String, Object>> in) {
        return in == null ? List.of() : in;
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

    /**
     * Pull whatever the user just sent into a value suitable for capturedVars.
     *  - text / button / interactive  → String
     *  - location                     → Map { latitude, longitude, name?, address? }
     *  - other (image, audio, ...)    → null (caller leaves the var unchanged)
     */
    private Object extractAnswerValue(WebhookEvent event) {
        try {
            JsonNode msg = messageNode(event);
            String type = msg.path("type").asText("");
            if ("location".equals(type)) {
                JsonNode loc = msg.path("location");
                java.util.Map<String, Object> out = new java.util.HashMap<>();
                if (loc.has("latitude"))  out.put("latitude",  loc.path("latitude").asDouble());
                if (loc.has("longitude")) out.put("longitude", loc.path("longitude").asDouble());
                if (loc.has("name"))      out.put("name",      loc.path("name").asText(null));
                if (loc.has("address"))   out.put("address",   loc.path("address").asText(null));
                return out;
            }
            if ("interactive".equals(type)) {
                JsonNode interactive = msg.path("interactive");
                String iType = interactive.path("type").asText("");
                if ("button_reply".equals(iType)) return interactive.path("button_reply").path("title").asText(null);
                if ("list_reply".equals(iType))   return interactive.path("list_reply").path("title").asText(null);
            }
            return extractTextBody(event);
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Return the chosen button/row id (e.g. "btn_0", "row_2") or null for non-interactive replies.
     * Used by captureAnswerAndResume to pick the right next node from buttonNextIds / rowNextIds.
     */
    private String extractChoiceId(WebhookEvent event) {
        try {
            JsonNode msg = messageNode(event);
            if (!"interactive".equals(msg.path("type").asText(""))) return null;
            JsonNode interactive = msg.path("interactive");
            String iType = interactive.path("type").asText("");
            if ("button_reply".equals(iType)) return interactive.path("button_reply").path("id").asText(null);
            if ("list_reply".equals(iType))   return interactive.path("list_reply").path("id").asText(null);
            return null;
        } catch (Exception e) {
            return null;
        }
    }

    /**
     * Pick the next node when resuming a paused action.
     *  - buttonMessage → look up buttonNextIds[btn-N] using the tapped button id (Meta sends btn_N).
     *  - listMessage   → look up rowNextIds[row-N] using the tapped row id.
     *  - everything else → fall through to action.nextId.
     * Falls back to nextId if the chosen handle isn't wired.
     */
    @SuppressWarnings("unchecked")
    private String nextIdForResume(Map<String, Object> action, WebhookEvent event) {
        if (action == null) return null;
        String type = (String) action.get("type");
        String fallback = (String) action.get("nextId");

        if ("buttonMessage".equals(type) || "listMessage".equals(type)) {
            String choiceId = extractChoiceId(event);
            String mapKey = "buttonMessage".equals(type) ? "buttonNextIds" : "rowNextIds";
            Map<String, String> map = (Map<String, String>) action.get(mapKey);
            if (choiceId != null && map != null) {
                String handle = choiceId.replace('_', '-'); // btn_0 → btn-0, row_2 → row-2
                String routed = map.get(handle);
                if (routed != null) return routed;
            }
        }
        return fallback;
    }

    private JsonNode messageNode(WebhookEvent event) {
        return objectMapper.valueToTree(event.getPayload())
                .path("entry").path(0)
                .path("changes").path(0)
                .path("value").path("messages").path(0);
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
