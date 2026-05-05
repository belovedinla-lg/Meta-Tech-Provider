package com.smartx.metaprovider.flowengine;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.WebhookEvent;

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Per-step execution context. Carries the current conversation, the access token
 * for outbound calls, the bag of captured variables, and the originating webhook
 * event (for sender phone / phone_number_id extraction).
 *
 * Variables follow a Python-ish dot/bracket path syntax inside `{{...}}`:
 *   {{name}}                   -> top-level value
 *   {{response.user.name}}     -> nested object property
 *   {{items.0.title}}          -> array index via dot
 *   {{items[0].title}}         -> array index via bracket
 * Missing paths render as empty strings; non-string values are JSON-serialized.
 */
public record FlowRunContext(
        WebhookEvent event,
        Conversation conversation,
        String senderPhone,
        String accessToken,
        Map<String, Object> capturedVars,
        ObjectMapper objectMapper
) {
    private static final Pattern VAR = Pattern.compile("\\{\\{\\s*([\\w.\\[\\]]+)\\s*\\}\\}");

    public String resolve(String template) {
        if (template == null) return null;
        Matcher m = VAR.matcher(template);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            Object val = resolvePath(m.group(1));
            m.appendReplacement(out, Matcher.quoteReplacement(stringify(val)));
        }
        m.appendTail(out);
        return out.toString();
    }

    private Object resolvePath(String path) {
        // Split on "." and "[" / "]" so users can write either dot or bracket form.
        String[] segments = path.split("[.\\[\\]]");
        Object cur = capturedVars;
        for (String seg : segments) {
            if (seg.isEmpty()) continue;
            if (cur == null) return null;
            if (cur instanceof Map<?, ?> map) {
                cur = map.get(seg);
            } else if (cur instanceof List<?> list) {
                try {
                    int idx = Integer.parseInt(seg);
                    cur = (idx >= 0 && idx < list.size()) ? list.get(idx) : null;
                } catch (NumberFormatException e) {
                    return null;
                }
            } else {
                return null;
            }
        }
        return cur;
    }

    private String stringify(Object val) {
        if (val == null) return "";
        if (val instanceof String s) return s;
        if (val instanceof Number || val instanceof Boolean) return val.toString();
        try {
            return objectMapper.writeValueAsString(val);
        } catch (Exception e) {
            return val.toString();
        }
    }
}
