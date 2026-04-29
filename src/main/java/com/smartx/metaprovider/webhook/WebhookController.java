package com.smartx.metaprovider.webhook;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@Slf4j
@RestController
@RequestMapping("/api/v1/webhooks")
@RequiredArgsConstructor
public class WebhookController {

    private final HmacSignatureValidator signatureValidator;
    private final WebhookHandlerService webhookHandlerService;
    private final WebhookEventRepository webhookEventRepository;
    private final AppProperties appProperties;

    @GetMapping("/meta")
    public ResponseEntity<String> verify(
            @RequestParam("hub.mode") String mode,
            @RequestParam("hub.verify_token") String verifyToken,
            @RequestParam("hub.challenge") String challenge) {
        if ("subscribe".equals(mode) &&
                appProperties.getMeta().getWebhookVerifyToken().equals(verifyToken)) {
            log.info("Webhook verification successful");
            return ResponseEntity.ok(challenge);
        }
        log.warn("Webhook verification failed: invalid verify_token");
        return ResponseEntity.status(403).body("Forbidden");
    }

    @PostMapping("/meta")
    public ResponseEntity<String> receive(
            @RequestBody byte[] rawBody,
            @RequestHeader(value = "X-Hub-Signature-256", required = false) String signature) {
        signatureValidator.validate(rawBody, signature);
        WebhookEvent event = webhookHandlerService.persistAndAcknowledge(rawBody);
        webhookHandlerService.processAsync(event);
        return ResponseEntity.ok("OK");
    }

    @GetMapping("/events")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<WebhookEvent>> getEvents(
            @RequestParam(required = false) String wabaId,
            @RequestParam(required = false) String eventType,
            @RequestParam(required = false) WebhookProcessingStatus status,
            Pageable pageable) {
        if (wabaId != null && eventType != null && status != null) {
            return ResponseEntity.ok(webhookEventRepository
                    .findByWabaIdAndEventTypeAndProcessingStatus(wabaId, eventType, status, pageable));
        } else if (wabaId != null) {
            return ResponseEntity.ok(webhookEventRepository.findByWabaId(wabaId, pageable));
        }
        return ResponseEntity.ok(webhookEventRepository.findAll(pageable));
    }
}
