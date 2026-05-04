package com.smartx.metaprovider.security;

import com.sendgrid.Method;
import com.sendgrid.Request;
import com.sendgrid.Response;
import com.sendgrid.SendGrid;
import com.sendgrid.helpers.mail.Mail;
import com.sendgrid.helpers.mail.objects.Content;
import com.sendgrid.helpers.mail.objects.Email;
import com.smartx.metaprovider.config.AppProperties;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.IOException;

@Slf4j
@Service
@RequiredArgsConstructor
public class EmailService {

    private final AppProperties appProperties;

    /**
     * Send an invitation email with a one-time set-password link.
     * Returns true if SendGrid accepted the request, false otherwise (caller falls back to
     * surfacing the link in the API response so the admin can share it manually).
     */
    public boolean sendInviteEmail(String toEmail, String inviteLink) {
        AppProperties.Email config = appProperties.getEmail();
        if (config.getSendgridApiKey() == null || config.getSendgridApiKey().isBlank()) {
            log.info("SendGrid API key not configured; skipping email send. inviteLink={}", inviteLink);
            return false;
        }

        Email from = new Email(config.getFromAddress(), config.getFromName());
        Email to = new Email(toEmail);
        String subject = "Set up your WhatsApp Business workspace";
        Content content = new Content("text/html", buildInviteHtml(inviteLink));
        Mail mail = new Mail(from, subject, to, content);

        SendGrid sg = new SendGrid(config.getSendgridApiKey());
        try {
            Request request = new Request();
            request.setMethod(Method.POST);
            request.setEndpoint("mail/send");
            request.setBody(mail.build());
            Response response = sg.api(request);
            if (response.getStatusCode() >= 200 && response.getStatusCode() < 300) {
                log.info("Invite email sent to {} (status={})", toEmail, response.getStatusCode());
                return true;
            }
            log.warn("SendGrid rejected invite email to {}: status={} body={}",
                    toEmail, response.getStatusCode(), response.getBody());
            return false;
        } catch (IOException e) {
            log.error("Failed to send invite email to {}: {}", toEmail, e.getMessage(), e);
            return false;
        }
    }

    /**
     * Send a password reset email. Same fallback semantics as sendInviteEmail.
     */
    public boolean sendPasswordResetEmail(String toEmail, String resetLink) {
        AppProperties.Email config = appProperties.getEmail();
        if (config.getSendgridApiKey() == null || config.getSendgridApiKey().isBlank()) {
            log.info("SendGrid API key not configured; skipping reset email send. resetLink={}", resetLink);
            return false;
        }

        Email from = new Email(config.getFromAddress(), config.getFromName());
        Email to = new Email(toEmail);
        String subject = "Reset your SmartX password";
        Content content = new Content("text/html", buildResetHtml(resetLink));
        Mail mail = new Mail(from, subject, to, content);

        SendGrid sg = new SendGrid(config.getSendgridApiKey());
        try {
            Request request = new Request();
            request.setMethod(Method.POST);
            request.setEndpoint("mail/send");
            request.setBody(mail.build());
            Response response = sg.api(request);
            if (response.getStatusCode() >= 200 && response.getStatusCode() < 300) {
                log.info("Password reset email sent to {} (status={})", toEmail, response.getStatusCode());
                return true;
            }
            log.warn("SendGrid rejected reset email to {}: status={} body={}",
                    toEmail, response.getStatusCode(), response.getBody());
            return false;
        } catch (IOException e) {
            log.error("Failed to send reset email to {}: {}", toEmail, e.getMessage(), e);
            return false;
        }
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
