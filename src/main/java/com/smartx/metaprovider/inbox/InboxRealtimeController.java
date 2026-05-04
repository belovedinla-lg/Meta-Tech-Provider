package com.smartx.metaprovider.inbox;

import com.smartx.metaprovider.security.MetaUserDetails;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;

/**
 * STOMP relay endpoints for live UI signals (typing, etc) that don't need
 * to be persisted in the inbox history. Authentication is enforced by the
 * JwtChannelInterceptor on CONNECT — we just trust the bound principal here.
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class InboxRealtimeController {

    private final SimpMessagingTemplate messaging;

    /**
     * Client publishes to /app/conversation/{id}/typing while the agent is typing.
     * We re-broadcast to /topic/conversation/{id}/typing with the agent email so
     * other agents viewing the same conversation can render a "X is typing…" pill.
     */
    @MessageMapping("/conversation/{id}/typing")
    public void typing(@DestinationVariable UUID id, Authentication auth) {
        if (auth == null || !(auth.getPrincipal() instanceof MetaUserDetails u)) return;
        String dest = "/topic/conversation/" + id + "/typing";
        messaging.convertAndSend(dest, Map.of(
                "email", u.getUsername(),
                "at", Instant.now().toString()));
    }
}
