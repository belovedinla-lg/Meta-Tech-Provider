package com.smartx.metaprovider.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;

@Data
@ConfigurationProperties(prefix = "app")
public class AppProperties {

    private Meta meta = new Meta();
    private Security security = new Security();
    private Encryption encryption = new Encryption();
    private Features features = new Features();
    private Email email = new Email();
    private Frontend frontend = new Frontend();

    @Data
    public static class Meta {
        private String appId;
        private String appSecret;
        private String configId;
        private String graphApiVersion = "v19.0";
        private String webhookVerifyToken;
        private String webhookUrl;
        private String defaultPhonePin = "000000";
    }

    @Data
    public static class Security {
        private String jwtSecret;
        private long jwtExpirationMs = 86400000L;
        private String adminUsername = "admin";
        private String adminPassword = "admin123";
    }

    @Data
    public static class Encryption {
        private String tokenKey;
    }

    @Data
    public static class Features {
        private boolean embeddedSignupEnabled = true;
        private boolean flowBuilderEnabled = true;
    }

    @Data
    public static class Email {
        // SendGrid (used when sendgridApiKey is set and smtpHost is blank).
        private String sendgridApiKey;
        // SMTP fallback (Gmail / Workspace / any provider). Used when smtpHost is set.
        private String smtpHost;
        private int smtpPort = 587;
        private String smtpUsername;
        private String smtpPassword;
        /** STARTTLS for 587 (Gmail), implicit SSL for 465. */
        private boolean smtpStartTls = true;
        // Common
        private String fromAddress = "no-reply@smartxtech.co";
        private String fromName = "SmartX";
    }

    @Data
    public static class Frontend {
        private String baseUrl = "https://localhost:5173";
    }
}
