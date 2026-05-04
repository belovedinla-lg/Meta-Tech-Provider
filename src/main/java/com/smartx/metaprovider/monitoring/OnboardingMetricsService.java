package com.smartx.metaprovider.monitoring;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.util.concurrent.atomic.AtomicLong;

@Slf4j
@Service
public class OnboardingMetricsService {

    private final Counter tokenExchangeAttempts;
    private final Counter tokenExchangeFailures;
    private final AtomicLong windowAttempts = new AtomicLong(0);
    private final AtomicLong windowFailures = new AtomicLong(0);

    public OnboardingMetricsService(MeterRegistry registry) {
        this.tokenExchangeAttempts = Counter.builder("onboarding.token_exchange.attempts")
                .description("Total token exchange attempts")
                .register(registry);
        this.tokenExchangeFailures = Counter.builder("onboarding.token_exchange.failures")
                .description("Total token exchange failures")
                .register(registry);
    }

    public void recordAttempt() {
        tokenExchangeAttempts.increment();
        windowAttempts.incrementAndGet();
    }

    public void recordFailure() {
        tokenExchangeFailures.increment();
        windowFailures.incrementAndGet();
    }

    @Scheduled(fixedDelay = 300_000) // every 5 minutes
    public void checkFailureRate() {
        long attempts = windowAttempts.getAndSet(0);
        long failures = windowFailures.getAndSet(0);
        if (attempts > 0) {
            double rate = (double) failures / attempts * 100;
            if (rate > 10.0) {
                log.warn("[ALERT] Token exchange failure rate={}% (failures={}, attempts={}) in last 5 minutes",
                        String.format("%.1f", rate), failures, attempts);
            }
        }
    }
}
