package com.smartx.metaprovider.monitoring;

import com.smartx.metaprovider.repository.IdempotencyRecordRepository;
import com.smartx.metaprovider.repository.OnboardingEventLogRepository;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

@Slf4j
@Component
@RequiredArgsConstructor
public class DataRetentionScheduler {

    private final WebhookEventRepository webhookEventRepository;
    private final OnboardingEventLogRepository onboardingEventLogRepository;
    private final IdempotencyRecordRepository idempotencyRecordRepository;

    @Scheduled(cron = "0 0 2 * * *") // 2 AM daily
    @Transactional
    public void purgeWebhookEvents() {
        Instant cutoff = Instant.now().minus(90, ChronoUnit.DAYS);
        int deleted = webhookEventRepository.deleteByCreatedAtBefore(cutoff);
        log.info("[PURGE] Deleted {} webhook_event records older than 90 days", deleted);
    }

    @Scheduled(cron = "0 0 3 * * *") // 3 AM daily
    @Transactional
    public void purgeOnboardingEventLogs() {
        Instant cutoff = Instant.now().minus(365, ChronoUnit.DAYS);
        int deleted = onboardingEventLogRepository.deleteByCreatedAtBefore(cutoff);
        log.info("[PURGE] Deleted {} onboarding_event_log records older than 1 year", deleted);
    }

    @Scheduled(cron = "0 0 4 * * *") // 4 AM daily
    @Transactional
    public void purgeIdempotencyRecords() {
        int deleted = idempotencyRecordRepository.deleteExpired(Instant.now());
        log.info("[PURGE] Deleted {} expired idempotency_record records", deleted);
    }
}
