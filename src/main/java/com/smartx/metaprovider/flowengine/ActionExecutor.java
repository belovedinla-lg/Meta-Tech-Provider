package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Message;
import com.smartx.metaprovider.domain.MessageDirection;
import com.smartx.metaprovider.domain.MessageStatus;
import com.smartx.metaprovider.domain.MessageType;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.inbox.InboxEventPublisher;
import com.smartx.metaprovider.meta.MetaApiClient;
import com.smartx.metaprovider.meta.dto.MessageResponse;
import com.smartx.metaprovider.meta.dto.TemplateConfig;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.ConversationRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.MessageRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

@Slf4j
@Component
@RequiredArgsConstructor
public class ActionExecutor {

    private static final int MAX_RETRIES = 3;
    private static final long[] BACKOFF_MS = {1000L, 2000L, 4000L};

    private final MetaApiClient metaApiClient;
    private final BusinessTokenRepository businessTokenRepository;
    private final CustomerRepository customerRepository;
    private final ConversationRepository conversationRepository;
    private final MessageRepository messageRepository;
    private final com.smartx.metaprovider.repository.AppUserRepository appUserRepository;
    private final InboxEventPublisher inboxEventPublisher;
    private final ApiRequestRunner apiRequestRunner;
    private final ObjectMapper objectMapper;

    /**
     * Build a per-step context for a webhook event. The flow engine uses this when
     * starting or resuming a flow run and threads it through each action invocation.
     */
    public FlowRunContext newContext(WebhookEvent event, com.smartx.metaprovider.domain.Conversation conv,
                                     java.util.Map<String, Object> capturedVars) {
        return new FlowRunContext(event, conv, extractSenderPhone(event),
                resolveAccessToken(event), capturedVars, objectMapper);
    }

    /**
     * Send a one-shot fallback text outside of any flow run. Used by FlowEngine when
     * an inbound message doesn't match any workflow trigger and the customer has
     * configured a "no-flow-matched" reply.
     */
    public void sendFallbackText(WebhookEvent event, String text) {
        if (text == null || text.isBlank()) return;
        String to = extractSenderPhone(event);
        if (to == null) return;
        String token = resolveAccessToken(event);
        if (token == null) {
            log.warn("[FLOW_ENGINE] fallback skipped: no access token for waba={}", event.getWabaId());
            return;
        }
        try {
            MessageResponse resp = metaApiClient.sendTextMessage(
                    event.getPhoneNumberId(), to, text, token);
            persistBotText(event, to, text, resp);
            log.info("[FLOW_ENGINE] Sent fallback message to {} (waba={})", to, event.getWabaId());
        } catch (Exception e) {
            log.warn("[FLOW_ENGINE] fallback send failed: {}", e.getMessage());
        }
    }

    /**
     * Execute one action. Returns CONTINUE to advance to the next step, or
     * PAUSE to suspend the run (e.g. askQuestion is awaiting an answer).
     */
    public ActionResult executeSingle(UUID workflowId, Map<String, Object> action, FlowRunContext ctx) {
        String type = (String) action.get("type");
        ActionResult[] result = { ActionResult.CONTINUE };
        executeWithRetry(workflowId, type, () -> {
            switch (type) {
                // Backend-format action types (legacy / programmatic).
                case "SEND_TEXT_MESSAGE" -> {
                    String text = ctx.resolve((String) action.get("text"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), text, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), text, resp);
                }
                case "SEND_TEMPLATE_MESSAGE" -> {
                    TemplateConfig template = new TemplateConfig();
                    template.setTemplateName((String) action.get("templateName"));
                    template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));
                    MessageResponse resp = metaApiClient.sendTemplateMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), template, ctx.accessToken());
                    persistBotTemplate(ctx.event(), ctx.senderPhone(), template, resp);
                }
                case "WEBHOOK_FORWARD" -> log.info("[FLOW_ENGINE] WEBHOOK_FORWARD action not yet implemented");

                // Frontend-format action types (saved by NodeConfigPanel).
                case "textMessage" -> {
                    String text = ctx.resolve((String) action.get("messageContent"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), text, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), text, resp);
                }
                case "templateMessage" -> {
                    TemplateConfig template = new TemplateConfig();
                    template.setTemplateName((String) action.get("templateName"));
                    template.setLanguageCode((String) action.getOrDefault("languageCode", "en_US"));

                    // Variables: list of strings (may contain {{var}} placeholders that we resolve at run time).
                    @SuppressWarnings("unchecked")
                    java.util.List<String> rawVars = (java.util.List<String>) action.get("variables");
                    if (rawVars != null && !rawVars.isEmpty()) {
                        java.util.List<java.util.Map<String, Object>> bodyParams = rawVars.stream()
                                .map(v -> {
                                    java.util.Map<String, Object> p = new java.util.HashMap<>();
                                    p.put("type", "text");
                                    p.put("text", ctx.resolve(v == null ? "" : v));
                                    return p;
                                })
                                .toList();
                        java.util.Map<String, Object> bodyComponent = new java.util.HashMap<>();
                        bodyComponent.put("type", "body");
                        bodyComponent.put("parameters", bodyParams);
                        template.setComponents(java.util.List.of(bodyComponent));
                    }

                    MessageResponse resp = metaApiClient.sendTemplateMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), template, ctx.accessToken());
                    persistBotTemplate(ctx.event(), ctx.senderPhone(), template, resp);
                }
                case "askQuestion" -> {
                    String question = ctx.resolve((String) action.get("questionText"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), question, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), question, resp);
                    result[0] = ActionResult.PAUSE;
                }
                case "apiRequest" -> executeApiRequest(action, ctx);

                case "buttonMessage" -> {
                    String text = ctx.resolve((String) action.get("messageContent"));
                    @SuppressWarnings("unchecked")
                    java.util.List<String> rawBtns = (java.util.List<String>) action.get("buttons");
                    java.util.List<String> btns = rawBtns == null
                            ? java.util.List.of()
                            : rawBtns.stream().map(ctx::resolve).toList();
                    MessageResponse resp = metaApiClient.sendButtonMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), text, btns, ctx.accessToken());
                    persistBotInteractive(ctx.event(), ctx.senderPhone(), text, btns, resp);
                    result[0] = ActionResult.PAUSE;
                }

                case "mediaMessage" -> {
                    String url = ctx.resolve((String) action.get("mediaUrl"));
                    String caption = ctx.resolve((String) action.get("caption"));
                    String mediaType = inferMediaType(url);
                    // Upload-then-send-by-id keeps WhatsApp delivery order in sync with our
                    // send order. Falls back to direct URL send if upload fails (e.g. URL
                    // not reachable from us but reachable from Meta).
                    MessageResponse resp;
                    try {
                        String mediaId = metaApiClient.uploadMediaFromUrl(
                                ctx.event().getPhoneNumberId(), url, ctx.accessToken());
                        resp = metaApiClient.sendMediaMessageById(
                                ctx.event().getPhoneNumberId(), ctx.senderPhone(), mediaType,
                                mediaId, caption, ctx.accessToken());
                    } catch (Exception uploadFail) {
                        log.warn("[FLOW_ENGINE] media upload failed, falling back to URL send: {}",
                                uploadFail.getMessage());
                        resp = metaApiClient.sendMediaMessage(
                                ctx.event().getPhoneNumberId(), ctx.senderPhone(), mediaType,
                                url, caption, ctx.accessToken());
                    }
                    persistBotMedia(ctx.event(), ctx.senderPhone(), mediaType, url, caption, resp);
                }

                case "delayWait" -> {
                    long seconds = parseDelaySeconds(action);
                    java.time.Instant resumeAt = java.time.Instant.now().plusSeconds(seconds);
                    log.info("[FLOW_ENGINE] delayWait → resume at {}", resumeAt);
                    // Stash resume timestamp where the engine can read it back.
                    ctx.capturedVars().put("__resume_at__", resumeAt.toString());
                    result[0] = ActionResult.PAUSE;
                }

                case "assignAgent" -> assignAgent(action, ctx);

                case "tagUser" -> tagUser(action, ctx);

                case "listMessage" -> {
                    String body = ctx.resolve((String) action.get("messageContent"));
                    String btnLabel = ctx.resolve((String) action.get("buttonLabel"));
                    String rawItems = ctx.resolve((String) action.get("items"));
                    java.util.List<String> rows = rawItems == null
                            ? java.util.List.of()
                            : java.util.Arrays.stream(rawItems.split("\\R"))
                                    .map(String::trim).filter(s -> !s.isBlank()).toList();
                    MessageResponse resp = metaApiClient.sendListMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(),
                            body, btnLabel, rows, ctx.accessToken());
                    persistBotInteractive(ctx.event(), ctx.senderPhone(), body, rows, resp);
                    result[0] = ActionResult.PAUSE;
                }

                case "locationPicker" -> {
                    String prompt = ctx.resolve((String) action.get("promptMessage"));
                    if (prompt == null || prompt.isBlank()) prompt = "Please share your location";
                    MessageResponse resp = metaApiClient.sendLocationRequest(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), prompt, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), "[location request] " + prompt, resp);
                    result[0] = ActionResult.PAUSE;
                }

                case "captureEmailPhone" -> {
                    String type2 = ((String) action.getOrDefault("captureType", "details")).toLowerCase();
                    String prompt = ctx.resolve((String) action.getOrDefault(
                            "promptMessage",
                            "Please share your " + type2 + ":"));
                    MessageResponse resp = metaApiClient.sendTextMessage(
                            ctx.event().getPhoneNumberId(), ctx.senderPhone(), prompt, ctx.accessToken());
                    persistBotText(ctx.event(), ctx.senderPhone(), prompt, resp);
                    result[0] = ActionResult.PAUSE;
                }

                case "condition" -> {
                    String expr = (String) action.get("condition");
                    boolean truthy = evaluateCondition(expr, ctx);
                    log.info("[FLOW_ENGINE] condition '{}' → {}", expr, truthy);
                    result[0] = truthy ? ActionResult.BRANCH_TRUE : ActionResult.BRANCH_FALSE;
                }

                default -> {
                    log.warn("[FLOW_ENGINE] Unknown action type: {}", type);
                    throw new IllegalStateException("Unsupported action type: " + type);
                }
            }
        });
        return result[0];
    }

    private void executeWithRetry(UUID workflowId, String actionType, Runnable action) {
        Exception lastException = null;
        for (int attempt = 0; attempt <= MAX_RETRIES; attempt++) {
            try {
                action.run();
                log.info("[FLOW_ENGINE] workflowId={} actionType={} outcome=SUCCESS attempt={}", workflowId, actionType, attempt);
                return;
            } catch (Exception e) {
                lastException = e;
                log.warn("[FLOW_ENGINE] workflowId={} actionType={} outcome=FAILED attempt={} error={}",
                        workflowId, actionType, attempt, e.getMessage());
                if (attempt < MAX_RETRIES) {
                    try { Thread.sleep(BACKOFF_MS[attempt]); } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
        }
        log.error("[FLOW_ENGINE] workflowId={} actionType={} EXHAUSTED retries error={}",
                workflowId, actionType, lastException != null ? lastException.getMessage() : "unknown");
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

    private String resolveAccessToken(WebhookEvent event) {
        if (event.getCustomer() == null) return null;
        return businessTokenRepository
                .findTopByCustomerOrderByCreatedAtDesc(event.getCustomer())
                .map(t -> t.getAccessToken())
                .orElse(null);
    }

    /** Parse {duration, unit} into seconds. Defaults: duration=0, unit=seconds. */
    private static long parseDelaySeconds(Map<String, Object> action) {
        Object dur = action.get("duration");
        long n;
        try {
            if (dur instanceof Number num) n = num.longValue();
            else if (dur instanceof String s && !s.isBlank()) n = Long.parseLong(s.trim());
            else n = 0;
        } catch (NumberFormatException e) { n = 0; }
        String unit = ((String) action.getOrDefault("unit", "seconds")).toLowerCase();
        return switch (unit) {
            case "minutes", "minute", "min" -> n * 60;
            case "hours",   "hour",   "hr"  -> n * 3600;
            case "days",    "day"           -> n * 86400;
            default -> n;
        };
    }

    /** Heuristic media-type inference from URL extension. */
    private static String inferMediaType(String url) {
        if (url == null) return "image";
        String lower = url.toLowerCase();
        int q = lower.indexOf('?');
        if (q >= 0) lower = lower.substring(0, q);
        if (lower.endsWith(".mp4") || lower.endsWith(".3gp")) return "video";
        if (lower.endsWith(".mp3") || lower.endsWith(".ogg") || lower.endsWith(".aac") || lower.endsWith(".amr")) return "audio";
        if (lower.endsWith(".pdf") || lower.endsWith(".doc") || lower.endsWith(".docx")
                || lower.endsWith(".xls") || lower.endsWith(".xlsx") || lower.endsWith(".ppt")
                || lower.endsWith(".pptx") || lower.endsWith(".txt") || lower.endsWith(".csv")) return "document";
        return "image";
    }

    /** Look up the conversation, set assignedAgent, flip bot_handling off, publish. */
    private void assignAgent(Map<String, Object> action, FlowRunContext ctx) {
        String agentRef = ctx.resolve((String) action.get("agentId"));
        if (agentRef == null || agentRef.isBlank()) {
            log.warn("[FLOW_ENGINE] assignAgent skipped: no agentId");
            return;
        }
        var agentOpt = appUserRepository.findByEmail(agentRef.toLowerCase());
        if (agentOpt.isEmpty()) {
            log.warn("[FLOW_ENGINE] assignAgent: no user with email={}", agentRef);
            return;
        }
        var conv = ctx.conversation();
        conv.setAssignedAgent(agentOpt.get());
        conv.setBotHandling(false);
        conversationRepository.save(conv);
        inboxEventPublisher.publishConversationUpdated(conv);
        log.info("[FLOW_ENGINE] assignAgent → {} for conversation {}", agentRef, conv.getId());
    }

    /** Add a tag to the conversation (deduplicated). */
    private void tagUser(Map<String, Object> action, FlowRunContext ctx) {
        String tag = ctx.resolve((String) action.get("tagName"));
        if (tag == null || tag.isBlank()) return;
        var conv = ctx.conversation();
        if (conv.getTags() == null) conv.setTags(new java.util.ArrayList<>());
        if (!conv.getTags().contains(tag)) {
            conv.getTags().add(tag);
            conversationRepository.save(conv);
            inboxEventPublisher.publishConversationUpdated(conv);
            log.info("[FLOW_ENGINE] tagUser → +{} for conversation {}", tag, conv.getId());
        }
    }

    /**
     * Tiny expression evaluator for the condition action.
     *  Supported syntaxes (left and right are {{var}}-substituted first):
     *    "{{var}} == value"        equality (string compare, case-insensitive)
     *    "{{var}} != value"        inequality
     *    "{{var}} contains value"  substring match
     *    "{{var}} is empty"        true when var is null/blank
     *    "{{var}} is not empty"    true when var has any non-blank content
     *    "{{var}}"                 truthy: non-blank, not "false", not "0"
     *  Quoted strings on the right ("hello" or 'hello') are stripped of quotes.
     *  Anything we can't parse evaluates to false and logs a warning.
     */
    private boolean evaluateCondition(String expr, FlowRunContext ctx) {
        if (expr == null || expr.isBlank()) return false;
        String resolved = ctx.resolve(expr).trim();
        // Tolerate a leading "if " prefix that flow authors naturally type.
        if (resolved.length() > 3 && resolved.regionMatches(true, 0, "if ", 0, 3)) {
            resolved = resolved.substring(3).trim();
        }

        // is empty / is not empty (check before splitting on whitespace below)
        if (resolved.toLowerCase().endsWith(" is not empty")) {
            String left = resolved.substring(0, resolved.length() - " is not empty".length()).trim();
            return !left.isBlank();
        }
        if (resolved.toLowerCase().endsWith(" is empty")) {
            String left = resolved.substring(0, resolved.length() - " is empty".length()).trim();
            return left.isBlank();
        }

        // contains
        int containsIdx = indexOfWord(resolved.toLowerCase(), " contains ");
        if (containsIdx >= 0) {
            String left = resolved.substring(0, containsIdx).trim();
            String right = stripQuotes(resolved.substring(containsIdx + " contains ".length()).trim());
            return left.toLowerCase().contains(right.toLowerCase());
        }

        // !=
        int neqIdx = resolved.indexOf("!=");
        if (neqIdx >= 0) {
            String left = resolved.substring(0, neqIdx).trim();
            String right = stripQuotes(resolved.substring(neqIdx + 2).trim());
            return !left.equalsIgnoreCase(right);
        }

        // ==
        int eqIdx = resolved.indexOf("==");
        if (eqIdx >= 0) {
            String left = resolved.substring(0, eqIdx).trim();
            String right = stripQuotes(resolved.substring(eqIdx + 2).trim());
            return left.equalsIgnoreCase(right);
        }

        // Bare value: truthy if non-blank, not "false", not "0"
        String lower = resolved.toLowerCase();
        return !resolved.isBlank() && !lower.equals("false") && !lower.equals("0") && !lower.equals("null");
    }

    private static int indexOfWord(String haystack, String needle) {
        return haystack.indexOf(needle);
    }

    private static String stripQuotes(String s) {
        if (s == null || s.length() < 2) return s;
        if ((s.startsWith("\"") && s.endsWith("\"")) || (s.startsWith("'") && s.endsWith("'"))) {
            return s.substring(1, s.length() - 1);
        }
        return s;
    }

    /**
     * Call an external HTTP endpoint and stash the response under the configured
     * variable so subsequent steps can interpolate it via {@code {{var.path}}}.
     * Errors do not abort the run — they are captured into the variable so the flow
     * author can branch on them later.
     */
    private void executeApiRequest(Map<String, Object> action, FlowRunContext ctx) {
        String method = (String) action.getOrDefault("method", "GET");
        String url = ctx.resolve((String) action.get("url"));
        String headersJson = ctx.resolve((String) action.get("headers"));
        String body = ctx.resolve((String) action.get("body"));
        String responseVar = (String) action.get("responseVariable");

        ApiRequestRunner.Result result = apiRequestRunner.run(method, url, headersJson, body);
        log.info("[FLOW_ENGINE] apiRequest {} {} → {} ({}ms)",
                method, url, result.statusCode(), result.durationMs());

        if (responseVar != null && !responseVar.isBlank()) {
            ctx.capturedVars().put(responseVar, apiRequestRunner.toCapturedValue(result));
        }
    }

    private void persistBotText(WebhookEvent event, String contactPhone, String text, MessageResponse resp) {
        Map<String, Object> content = Map.of(
                "messaging_product", "whatsapp",
                "to", contactPhone,
                "type", "text",
                "text", Map.of("body", text));
        persistBotMessage(event, contactPhone, MessageType.TEXT, content, text, resp);
    }

    private void persistBotTemplate(WebhookEvent event, String contactPhone, TemplateConfig template, MessageResponse resp) {
        Map<String, Object> content = Map.of(
                "messaging_product", "whatsapp",
                "to", contactPhone,
                "type", "template",
                "template", Map.of(
                        "name", template.getTemplateName(),
                        "language", Map.of("code", template.getLanguageCode())));
        persistBotMessage(event, contactPhone, MessageType.TEMPLATE,
                content, "[template:" + template.getTemplateName() + "]", resp);
    }

    private void persistBotMessage(WebhookEvent event, String contactPhone, MessageType type,
                                   Map<String, Object> content, String textBody, MessageResponse resp) {
        try {
            String wabaId = event.getWabaId();
            if (wabaId == null) return;
            conversationRepository.findByWabaIdAndContactPhone(wabaId, contactPhone)
                    .ifPresent(conv -> {
                        Instant now = Instant.now();
                        Message msg = Message.builder()
                                .conversation(conv)
                                .direction(MessageDirection.BOT_OUTBOUND)
                                .type(type)
                                .content(content)
                                .textBody(textBody)
                                .waMessageId(resp == null ? null : resp.getMessageId())
                                .status(MessageStatus.SENT)
                                .build();
                        msg.setCreatedAt(now);
                        messageRepository.save(msg);
                        conv.setLastMessageAt(now);
                        conversationRepository.save(conv);
                        inboxEventPublisher.publishMessage(conv, msg);
                    });
        } catch (Exception e) {
            // Persistence is best-effort: the customer already received the WhatsApp message.
            log.warn("[FLOW_ENGINE] Failed to persist BOT_OUTBOUND message: {}", e.getMessage());
        }
    }

    private void persistBotInteractive(WebhookEvent event, String contactPhone, String text,
                                       java.util.List<String> buttonTitles, MessageResponse resp) {
        Map<String, Object> content = Map.of(
                "messaging_product", "whatsapp",
                "to", contactPhone,
                "type", "interactive",
                "interactive", Map.of(
                        "type", "button",
                        "body", Map.of("text", text == null ? "" : text),
                        "action", Map.of("buttons", buttonTitles == null ? java.util.List.of() : buttonTitles)));
        String summary = (text == null ? "" : text)
                + " [" + String.join(" / ", buttonTitles == null ? java.util.List.of() : buttonTitles) + "]";
        persistBotMessage(event, contactPhone, MessageType.INTERACTIVE, content, summary, resp);
    }

    private void persistBotMedia(WebhookEvent event, String contactPhone, String mediaType,
                                 String mediaUrl, String caption, MessageResponse resp) {
        Map<String, Object> media = caption != null && !caption.isBlank()
                ? Map.of("link", mediaUrl, "caption", caption)
                : Map.of("link", mediaUrl);
        Map<String, Object> content = Map.of(
                "messaging_product", "whatsapp",
                "to", contactPhone,
                "type", mediaType,
                mediaType, media);
        MessageType t = switch (mediaType) {
            case "video" -> MessageType.VIDEO;
            case "audio" -> MessageType.AUDIO;
            case "document" -> MessageType.DOCUMENT;
            default -> MessageType.IMAGE;
        };
        String summary = "[" + mediaType + "] " + (caption == null ? mediaUrl : caption);
        persistBotMessage(event, contactPhone, t, content, summary, resp);
    }
}
