package com.smartx.metaprovider.security;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.domain.AppUser;
import com.smartx.metaprovider.repository.AppUserRepository;
import com.smartx.metaprovider.security.dto.ForgotPasswordRequest;
import com.smartx.metaprovider.security.dto.LoginRequest;
import com.smartx.metaprovider.security.dto.LoginResponse;
import com.smartx.metaprovider.security.dto.MeResponse;
import com.smartx.metaprovider.security.dto.ResetPasswordRequest;
import com.smartx.metaprovider.security.dto.SetInitialPasswordRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Optional;

@Slf4j
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final JwtTokenProvider jwtTokenProvider;
    private final AppProperties appProperties;
    private final AppUserRepository appUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final InvitationService invitationService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        try {
            // Path 1: env-configured platform admin (kept for backward compat)
            String adminUser = appProperties.getSecurity().getAdminUsername();
            String adminPass = appProperties.getSecurity().getAdminPassword();
            if (adminUser.equals(request.getUsername()) && adminPass.equals(request.getPassword())) {
                String token = jwtTokenProvider.generateToken(adminUser, List.of("ADMIN"), null);
                return ResponseEntity.ok(new LoginResponse(token, adminUser, "ADMIN"));
            }

            // Path 2: DB-backed user (email + password)
            Optional<AppUser> userOpt = appUserRepository.findByEmail(request.getUsername());
            if (userOpt.isPresent()) {
                AppUser user = userOpt.get();
                if (user.isActive()
                        && user.getPasswordHash() != null
                        && passwordEncoder.matches(request.getPassword(), user.getPasswordHash())) {
                    String role = user.getRole().name();
                    String token = jwtTokenProvider.generateToken(user.getEmail(), List.of(role), user.getWabaId());
                    return ResponseEntity.ok(new LoginResponse(token, user.getEmail(), role));
                }
            }

            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body("Invalid username or password");
        } catch (Exception e) {
            log.error("Login error: {}", e.getMessage(), e);
            throw e;
        }
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
        // Always return 204 — never reveal whether the email is registered.
        invitationService.requestPasswordReset(request.getEmail());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/reset-password")
    public ResponseEntity<LoginResponse> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        String hashed = passwordEncoder.encode(request.getPassword());
        AppUser user = invitationService.consumePasswordResetToken(request.getToken(), hashed);
        String role = user.getRole().name();
        String token = jwtTokenProvider.generateToken(user.getEmail(), List.of(role), user.getWabaId());
        return ResponseEntity.ok(new LoginResponse(token, user.getEmail(), role));
    }

    @PostMapping("/set-initial-password")
    public ResponseEntity<LoginResponse> setInitialPassword(@Valid @RequestBody SetInitialPasswordRequest request) {
        String hashed = passwordEncoder.encode(request.getPassword());
        AppUser user = invitationService.consumeFirstLoginToken(
                request.getToken(), hashed, request.getDisplayName());
        String role = user.getRole().name();
        String token = jwtTokenProvider.generateToken(user.getEmail(), List.of(role), user.getWabaId());
        return ResponseEntity.ok(new LoginResponse(token, user.getEmail(), role));
    }

    @GetMapping("/me")
    public ResponseEntity<MeResponse> me(Authentication authentication) {
        String username = authentication.getName();

        // Synthetic profile for env-configured platform admin (no DB row)
        String adminUser = appProperties.getSecurity().getAdminUsername();
        if (adminUser.equals(username)) {
            return ResponseEntity.ok(new MeResponse(adminUser, "Platform Admin", "ADMIN", null));
        }

        return appUserRepository.findByEmail(username)
                .map(u -> ResponseEntity.ok(new MeResponse(
                        u.getEmail(), u.getDisplayName(), u.getRole().name(), u.getWabaId())))
                .orElseGet(() -> ResponseEntity.status(HttpStatus.NOT_FOUND).build());
    }
}
