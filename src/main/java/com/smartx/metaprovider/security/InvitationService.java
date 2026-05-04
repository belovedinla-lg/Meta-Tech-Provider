package com.smartx.metaprovider.security;

import com.smartx.metaprovider.domain.AppUser;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.PasswordResetToken;
import com.smartx.metaprovider.domain.PasswordResetTokenType;
import com.smartx.metaprovider.domain.UserRole;
import com.smartx.metaprovider.onboarding.exception.ResourceNotFoundException;
import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.repository.AppUserRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.PasswordResetTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Base64;

@Slf4j
@Service
@RequiredArgsConstructor
public class InvitationService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final long FIRST_LOGIN_TTL_HOURS = 24;
    private static final long PASSWORD_RESET_TTL_HOURS = 1;

    private final AppUserRepository appUserRepository;
    private final CustomerRepository customerRepository;
    private final PasswordResetTokenRepository tokenRepository;
    private final EmailService emailService;
    private final AppProperties appProperties;

    public record InvitationResult(String inviteLink, boolean emailSent) {}

    /**
     * Creates an inactive WABA_OWNER user and a FIRST_LOGIN token, attempts to email
     * the invite link, and returns both the link (for admin fallback) and whether email
     * delivery succeeded.
     */
    @Transactional
    public InvitationResult createOwnerInvitation(String wabaId, String email) {
        Customer customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found for wabaId=" + wabaId));
        return createUserAndInvitation(UserRole.WABA_OWNER, wabaId, customer, email);
    }

    /**
     * Invite an owner for a customer that doesn't have a WABA yet. The new AppUser is
     * linked to the customer (customer_id set) but their waba_id stays null until the
     * owner completes embedded signup, which attaches a WABA to this customer row.
     */
    public InvitationResult createOwnerInvitationForCustomer(Customer customer, String email) {
        return createUserAndInvitation(UserRole.WABA_OWNER, customer.getWabaId(), customer, email);
    }

    /**
     * Creates an inactive WABA_AGENT user for the same WABA as the calling owner and
     * dispatches an invitation email.
     */
    @Transactional
    public InvitationResult createAgentInvitation(String wabaId, String email) {
        Customer customer = customerRepository.findByWabaId(wabaId)
                .orElseThrow(() -> new ResourceNotFoundException("Customer not found for wabaId=" + wabaId));
        return createUserAndInvitation(UserRole.WABA_AGENT, wabaId, customer, email);
    }

    private InvitationResult createUserAndInvitation(UserRole role, String wabaId, Customer customer, String email) {
        if (appUserRepository.existsByEmail(email.toLowerCase())) {
            throw new IllegalStateException("A user with this email already exists: " + email);
        }

        AppUser user = AppUser.builder()
                .email(email.toLowerCase())
                .role(role)
                .wabaId(wabaId)
                .customer(customer)
                .isActive(true)
                .emailVerified(false)
                .build();
        appUserRepository.save(user);

        String rawToken = generateRawToken();
        PasswordResetToken token = PasswordResetToken.builder()
                .user(user)
                .tokenHash(sha256(rawToken))
                .type(PasswordResetTokenType.FIRST_LOGIN)
                .expiresAt(Instant.now().plus(FIRST_LOGIN_TTL_HOURS, ChronoUnit.HOURS))
                .build();
        tokenRepository.save(token);

        String inviteLink = appProperties.getFrontend().getBaseUrl()
                + "/onboarding/set-password?token=" + rawToken;
        boolean emailSent = emailService.sendInviteEmail(email, inviteLink);
        return new InvitationResult(inviteLink, emailSent);
    }

    /**
     * Best-effort password reset request. Always silent on whether the email is registered
     * (security: don't leak which emails have accounts). If the email matches an active user
     * with a password set, a PASSWORD_RESET token is created and an email is sent.
     */
    @Transactional
    public void requestPasswordReset(String email) {
        appUserRepository.findByEmail(email.toLowerCase()).ifPresent(user -> {
            if (!user.isActive() || user.getPasswordHash() == null) return;

            String rawToken = generateRawToken();
            PasswordResetToken token = PasswordResetToken.builder()
                    .user(user)
                    .tokenHash(sha256(rawToken))
                    .type(PasswordResetTokenType.PASSWORD_RESET)
                    .expiresAt(Instant.now().plus(PASSWORD_RESET_TTL_HOURS, ChronoUnit.HOURS))
                    .build();
            tokenRepository.save(token);

            String resetLink = appProperties.getFrontend().getBaseUrl()
                    + "/reset-password?token=" + rawToken;
            emailService.sendPasswordResetEmail(user.getEmail(), resetLink);
        });
    }

    /**
     * Consumes a PASSWORD_RESET token: rotates the user's password, marks token used.
     */
    @Transactional
    public AppUser consumePasswordResetToken(String rawToken, String hashedPassword) {
        PasswordResetToken token = tokenRepository.findByTokenHash(sha256(rawToken))
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired reset link"));
        if (token.getType() != PasswordResetTokenType.PASSWORD_RESET) {
            throw new IllegalArgumentException("Token is not a password-reset token");
        }
        if (token.getUsedAt() != null) {
            throw new IllegalArgumentException("Reset link already used");
        }
        if (token.getExpiresAt().isBefore(Instant.now())) {
            throw new IllegalArgumentException("Reset link has expired");
        }

        AppUser user = token.getUser();
        user.setPasswordHash(hashedPassword);
        appUserRepository.save(user);

        token.setUsedAt(Instant.now());
        tokenRepository.save(token);

        return user;
    }

    /**
     * Consumes a FIRST_LOGIN token: sets the user's password + display name,
     * marks email_verified, marks token as used. Returns the user.
     */
    @Transactional
    public AppUser consumeFirstLoginToken(String rawToken, String hashedPassword, String displayName) {
        PasswordResetToken token = tokenRepository.findByTokenHash(sha256(rawToken))
                .orElseThrow(() -> new IllegalArgumentException("Invalid or expired invitation"));
        if (token.getType() != PasswordResetTokenType.FIRST_LOGIN) {
            throw new IllegalArgumentException("Token is not a first-login invitation");
        }
        if (token.getUsedAt() != null) {
            throw new IllegalArgumentException("Invitation already used");
        }
        if (token.getExpiresAt().isBefore(Instant.now())) {
            throw new IllegalArgumentException("Invitation has expired");
        }

        AppUser user = token.getUser();
        user.setPasswordHash(hashedPassword);
        user.setDisplayName(displayName);
        user.setEmailVerified(true);
        appUserRepository.save(user);

        token.setUsedAt(Instant.now());
        tokenRepository.save(token);

        return user;
    }

    private static String generateRawToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    static String sha256(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(digest);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 not available", e);
        }
    }
}
