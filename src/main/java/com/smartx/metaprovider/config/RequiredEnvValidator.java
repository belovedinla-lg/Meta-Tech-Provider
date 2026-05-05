package com.smartx.metaprovider.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.ApplicationListener;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

@Slf4j
@Component
@Profile("!dev")
public class RequiredEnvValidator implements ApplicationListener<ApplicationReadyEvent> {

    private static final List<String> REQUIRED_ENV_VARS = List.of(
            "DATABASE_URL",
            "DATABASE_USERNAME",
            "DATABASE_PASSWORD",
            "META_APP_ID",
            "META_APP_SECRET",
            "TOKEN_ENCRYPTION_KEY",
            "JWT_SECRET",
            "WEBHOOK_VERIFY_TOKEN",
            "GRAPH_API_VERSION"
    );

    @Override
    public void onApplicationEvent(ApplicationReadyEvent event) {
        List<String> missing = new ArrayList<>();
        for (String var : REQUIRED_ENV_VARS) {
            String value = System.getenv(var);
            if (value == null || value.isBlank()) {
                missing.add(var);
            }
        }
        if (!missing.isEmpty()) {
            String message = "Application startup failed. Missing required environment variables: " + missing;
            log.error(message);
            throw new IllegalStateException(message);
        }
        log.info("All required environment variables are present.");
    }
}
