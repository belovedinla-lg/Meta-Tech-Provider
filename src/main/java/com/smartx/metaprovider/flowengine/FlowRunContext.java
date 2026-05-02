package com.smartx.metaprovider.flowengine;

import com.smartx.metaprovider.domain.Conversation;
import com.smartx.metaprovider.domain.WebhookEvent;

import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Per-step execution context. Carries the current conversation, the access token
 * for outbound calls, the bag of captured variables, and the originating webhook
 * event (for sender phone / phone_number_id extraction).
 */
public record FlowRunContext(
        WebhookEvent event,
        Conversation conversation,
        String senderPhone,
        String accessToken,
        Map<String, Object> capturedVars
) {
    private static final Pattern VAR = Pattern.compile("\\{\\{\\s*(\\w+)\\s*\\}\\}");

    /** Replace `{{varName}}` placeholders with captured values; missing → empty string. */
    public String resolve(String template) {
        if (template == null) return null;
        Matcher m = VAR.matcher(template);
        StringBuilder out = new StringBuilder();
        while (m.find()) {
            Object val = capturedVars.get(m.group(1));
            m.appendReplacement(out, Matcher.quoteReplacement(val == null ? "" : val.toString()));
        }
        m.appendTail(out);
        return out.toString();
    }
}
