package com.smartx.metaprovider.security;

import com.sendgrid.Method;
import com.sendgrid.Request;
import com.sendgrid.Response;
import com.sendgrid.SendGrid;
import com.sendgrid.helpers.mail.Mail;
import com.sendgrid.helpers.mail.objects.Content;
import com.sendgrid.helpers.mail.objects.Email;
import com.smartx.metaprovider.config.AppProperties;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Properties;

/**
 * Sends transactional emails. Picks the first configured transport at call time:
 *   1. SMTP   — when smtpHost is set (Gmail with app password, Workspace, etc.)
 *   2. SendGrid — when sendgridApiKey is set
 *   3. Log-only — neither configured; the call returns false and the link/code
 *                is left in the API response so admins can share manually.
 *
 * Picking per-call (rather than at startup) lets you flip transports just by
 * editing .env + restart, without touching code.
 */
@Slf4j
@Service
public class EmailService {

    private final AppProperties appProperties;
    private final com.smartx.metaprovider.repository.EmailSettingsRepository emailSettingsRepository;

    public EmailService(AppProperties appProperties,
                        com.smartx.metaprovider.repository.EmailSettingsRepository emailSettingsRepository) {
        this.appProperties = appProperties;
        this.emailSettingsRepository = emailSettingsRepository;
    }

    /**
     * Resolve the effective email config: DB overrides AppProperties when set.
     * Lets admins flip transports from the UI without restart.
     */
    private AppProperties.Email effectiveConfig() {
        var fromYaml = appProperties.getEmail();
        var db = emailSettingsRepository.get();
        if (db == null || db.getTransport() == null
                || "NONE".equalsIgnoreCase(db.getTransport())) {
            return fromYaml;
        }
        AppProperties.Email merged = new AppProperties.Email();
        merged.setSendgridApiKey(fromYaml.getSendgridApiKey());
        merged.setSmtpHost(fromYaml.getSmtpHost());
        merged.setSmtpPort(fromYaml.getSmtpPort());
        merged.setSmtpUsername(fromYaml.getSmtpUsername());
        merged.setSmtpPassword(fromYaml.getSmtpPassword());
        merged.setSmtpStartTls(fromYaml.isSmtpStartTls());
        merged.setFromAddress(fromYaml.getFromAddress());
        merged.setFromName(fromYaml.getFromName());

        if ("SMTP".equalsIgnoreCase(db.getTransport())) {
            merged.setSendgridApiKey(null);
            if (db.getSmtpHost() != null && !db.getSmtpHost().isBlank()) merged.setSmtpHost(db.getSmtpHost());
            if (db.getSmtpPort() != null) merged.setSmtpPort(db.getSmtpPort());
            if (db.getSmtpUsername() != null && !db.getSmtpUsername().isBlank()) merged.setSmtpUsername(db.getSmtpUsername());
            if (db.getSmtpPassword() != null && !db.getSmtpPassword().isBlank()) merged.setSmtpPassword(db.getSmtpPassword());
            if (db.getSmtpStartTls() != null) merged.setSmtpStartTls(db.getSmtpStartTls());
        } else if ("SENDGRID".equalsIgnoreCase(db.getTransport())) {
            merged.setSmtpHost(null);
            if (db.getSendgridApiKey() != null && !db.getSendgridApiKey().isBlank()) merged.setSendgridApiKey(db.getSendgridApiKey());
        }
        if (db.getFromAddress() != null && !db.getFromAddress().isBlank()) merged.setFromAddress(db.getFromAddress());
        if (db.getFromName() != null && !db.getFromName().isBlank()) merged.setFromName(db.getFromName());
        return merged;
    }

    public boolean sendInviteEmail(String toEmail, String inviteLink) {
        return send(toEmail, "Set up your WhatsApp Business workspace", buildInviteHtml(inviteLink),
                "inviteLink=" + inviteLink);
    }

    public boolean sendPasswordResetEmail(String toEmail, String resetLink) {
        return send(toEmail, "Reset your SmartX password", buildResetHtml(resetLink),
                "resetLink=" + resetLink);
    }

    public TestResult sendTestEmail(String toEmail) {
        AppProperties.Email cfg = effectiveConfig();
        String mode = pickMode(cfg);
        if ("NONE".equals(mode)) {
            return new TestResult(-2, "Neither SMTP nor SendGrid configured");
        }
        String html = "<p>This is a test email from your SmartX deployment to confirm the configured "
                + mode + " transport is working. If you got this, you're all set.</p>"
                + "<p style='color:#6b7280'>From: " + cfg.getFromAddress() + " (" + mode + ")</p>";
        try {
            int status = doSend(toEmail, "SmartX email check", html, mode, cfg);
            log.info("[EMAIL TEST] to={} mode={} status={}", toEmail, mode, status);
            boolean ok = status >= 200 && status < 300;
            return new TestResult(status, ok ? "ok via " + mode
                    : "Send failed via " + mode + " (status " + status + ")");
        } catch (Exception e) {
            log.error("[EMAIL TEST] failed via {} to {}: {}", mode, toEmail, e.getMessage());
            return new TestResult(-1, mode + ": " + e.getMessage());
        }
    }

    public record TestResult(int statusCode, String message) {}

    private boolean send(String toEmail, String subject, String html, String fallbackLog) {
        AppProperties.Email cfg = effectiveConfig();
        String mode = pickMode(cfg);
        if ("NONE".equals(mode)) {
            log.info("Email transport not configured; skipping send to {}. {}", toEmail, fallbackLog);
            return false;
        }
        try {
            int status = doSend(toEmail, subject, html, mode, cfg);
            if (status >= 200 && status < 300) {
                log.info("Email sent to {} via {} (status={})", toEmail, mode, status);
                return true;
            }
            log.warn("Email rejected by {} for {}: status={}", mode, toEmail, status);
            return false;
        } catch (Exception e) {
            log.error("Email send to {} via {} failed: {}", toEmail, mode, e.getMessage(), e);
            return false;
        }
    }

    private String pickMode(AppProperties.Email cfg) {
        if (cfg.getSmtpHost() != null && !cfg.getSmtpHost().isBlank()) return "SMTP";
        if (cfg.getSendgridApiKey() != null && !cfg.getSendgridApiKey().isBlank()) return "SENDGRID";
        return "NONE";
    }

    private int doSend(String toEmail, String subject, String html, String mode, AppProperties.Email cfg)
            throws Exception {
        if ("SMTP".equals(mode)) return sendSmtp(toEmail, subject, html, cfg);
        if ("SENDGRID".equals(mode)) return sendSendGrid(toEmail, subject, html, cfg);
        throw new IllegalStateException("Unknown email mode: " + mode);
    }

    /** Plain SMTP via JavaMail. Uses STARTTLS on 587, SSL on 465. */
    private int sendSmtp(String toEmail, String subject, String html, AppProperties.Email cfg) throws Exception {
        JavaMailSenderImpl sender = new JavaMailSenderImpl();
        sender.setHost(cfg.getSmtpHost());
        sender.setPort(cfg.getSmtpPort());
        sender.setUsername(cfg.getSmtpUsername());
        sender.setPassword(cfg.getSmtpPassword());
        sender.setDefaultEncoding(StandardCharsets.UTF_8.name());

        Properties props = sender.getJavaMailProperties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.auth", "true");
        if (cfg.getSmtpPort() == 465) {
            props.put("mail.smtp.ssl.enable", "true");
        } else if (cfg.isSmtpStartTls()) {
            props.put("mail.smtp.starttls.enable", "true");
            props.put("mail.smtp.starttls.required", "true");
        }
        props.put("mail.smtp.connectiontimeout", "10000");
        props.put("mail.smtp.timeout", "10000");
        props.put("mail.smtp.writetimeout", "10000");

        MimeMessage message = sender.createMimeMessage();
        MimeMessageHelper helper = new MimeMessageHelper(message, false, "UTF-8");
        helper.setFrom(new InternetAddress(cfg.getFromAddress(), cfg.getFromName()));
        helper.setTo(toEmail);
        helper.setSubject(subject);
        helper.setText(html, true); // html=true
        sender.send(message);
        return 202; // synthesize a 2xx for callers — real status came implicitly from no-throw
    }

    private int sendSendGrid(String toEmail, String subject, String html, AppProperties.Email cfg) throws IOException {
        Email from = new Email(cfg.getFromAddress(), cfg.getFromName());
        Email to = new Email(toEmail);
        Content content = new Content("text/html", html);
        Mail mail = new Mail(from, subject, to, content);

        SendGrid sg = new SendGrid(cfg.getSendgridApiKey());
        Request request = new Request();
        request.setMethod(Method.POST);
        request.setEndpoint("mail/send");
        request.setBody(mail.build());
        Response response = sg.api(request);
        if (response.getStatusCode() < 200 || response.getStatusCode() >= 300) {
            log.warn("[SENDGRID] non-2xx response: status={} body={}",
                    response.getStatusCode(), response.getBody());
        }
        return response.getStatusCode();
    }

    private String buildResetHtml(String resetLink) {
        return """
                <!doctype html>
                <html><body style="font-family:-apple-system,system-ui,sans-serif;color:#1f2937;line-height:1.6">
                  <h2 style="color:#111827">Reset your password</h2>
                  <p>We received a request to reset your SmartX password. If that wasn't you, you can ignore this email.</p>
                  <p style="margin:24px 0">
                    <a href="%s" style="display:inline-block;padding:12px 24px;background:#7C3AED;color:white;text-decoration:none;border-radius:6px;font-weight:600">Reset password</a>
                  </p>
                  <p style="color:#6b7280;font-size:14px">This link expires in 1 hour. If the button doesn't work, copy and paste this URL:</p>
                  <p style="color:#6b7280;font-size:13px;word-break:break-all">%s</p>
                </body></html>
                """.formatted(resetLink, resetLink);
    }

    private String buildInviteHtml(String inviteLink) {
        return """
                <!doctype html>
                <html><body style="font-family:-apple-system,system-ui,sans-serif;color:#1f2937;line-height:1.6">
                  <h2 style="color:#111827">Welcome to SmartX</h2>
                  <p>You've been invited to manage your WhatsApp Business workspace.</p>
                  <p style="margin:24px 0">
                    <a href="%s" style="display:inline-block;padding:12px 24px;background:#7C3AED;color:white;text-decoration:none;border-radius:6px;font-weight:600">Set up your account</a>
                  </p>
                  <p style="color:#6b7280;font-size:14px">This link expires in 24 hours. If the button doesn't work, copy and paste this URL:</p>
                  <p style="color:#6b7280;font-size:13px;word-break:break-all">%s</p>
                </body></html>
                """.formatted(inviteLink, inviteLink);
    }
}
