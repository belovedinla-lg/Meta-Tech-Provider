package com.smartx.metaprovider.inbox;

import com.smartx.metaprovider.security.MetaUserDetails;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

import java.security.Principal;
import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentMap;

/**
 * In-memory online-agent registry keyed by wabaId. Updates flow on STOMP
 * connect/disconnect. We broadcast the full set on every change so clients
 * don't need to merge incremental events.
 *
 * Caveat: a single user with two browser tabs counts as one online entry;
 * disconnecting one tab broadcasts a remove if no other session for the same
 * email exists. Tracking sessions per email handles this.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class PresenceTracker {

    private final SimpMessagingTemplate messaging;

    /** wabaId → email → count of open sessions (a user may have multiple tabs). */
    private final ConcurrentMap<String, ConcurrentMap<String, Integer>> sessions = new ConcurrentHashMap<>();
    /** sessionId → (wabaId, email) so we know what to decrement on disconnect. */
    private final ConcurrentMap<String, SessionInfo> sessionIndex = new ConcurrentHashMap<>();

    private record SessionInfo(String wabaId, String email) {}

    @EventListener
    public void onConnect(SessionConnectedEvent event) {
        Principal principal = event.getUser();
        if (!(principal instanceof Authentication auth) || !(auth.getPrincipal() instanceof MetaUserDetails u)) return;
        String email = u.getUsername();
        String wabaId = u.getWabaId();
        if (email == null || wabaId == null) return;

        String sessionId = sessionIdOf(event.getMessage());
        if (sessionId == null) return;

        sessionIndex.put(sessionId, new SessionInfo(wabaId, email));
        sessions
                .computeIfAbsent(wabaId, k -> new ConcurrentHashMap<>())
                .merge(email, 1, Integer::sum);
        broadcast(wabaId);
        log.info("[PRESENCE] connect waba={} email={} sessions={}", wabaId, email,
                sessions.get(wabaId).get(email));
    }

    @EventListener
    public void onDisconnect(SessionDisconnectEvent event) {
        String sessionId = event.getSessionId();
        SessionInfo info = sessionIndex.remove(sessionId);
        if (info == null) return;

        ConcurrentMap<String, Integer> wabaSessions = sessions.get(info.wabaId());
        if (wabaSessions == null) return;
        wabaSessions.compute(info.email(), (k, v) -> {
            if (v == null || v <= 1) return null; // remove from map
            return v - 1;
        });
        if (wabaSessions.isEmpty()) sessions.remove(info.wabaId());
        broadcast(info.wabaId());
        log.info("[PRESENCE] disconnect waba={} email={}", info.wabaId(), info.email());
    }

    /** Set of agent emails currently online for a WABA. */
    public Set<String> onlineFor(String wabaId) {
        ConcurrentMap<String, Integer> ws = sessions.get(wabaId);
        return ws == null ? Collections.emptySet() : Set.copyOf(ws.keySet());
    }

    private void broadcast(String wabaId) {
        messaging.convertAndSend(
                "/topic/waba/" + wabaId + "/presence",
                onlineFor(wabaId));
    }

    private static String sessionIdOf(org.springframework.messaging.Message<?> message) {
        Object id = message.getHeaders().get("simpSessionId");
        return id == null ? null : id.toString();
    }
}
