package com.smartx.metaprovider.security;

import com.smartx.metaprovider.config.AppProperties;
import com.smartx.metaprovider.security.dto.LoginRequest;
import com.smartx.metaprovider.security.dto.LoginResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@Slf4j
@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {

    private final JwtTokenProvider jwtTokenProvider;
    private final AppProperties appProperties;

    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody LoginRequest request) {
        try {
            String expectedUsername = appProperties.getSecurity().getAdminUsername();
            String expectedPassword = appProperties.getSecurity().getAdminPassword();

            if (!expectedUsername.equals(request.getUsername()) ||
                !expectedPassword.equals(request.getPassword())) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                        .body("Invalid username or password");
            }

            String token = jwtTokenProvider.generateToken(
                    request.getUsername(),
                    List.of("ADMIN"),
                    null
            );

            return ResponseEntity.ok(new LoginResponse(token, request.getUsername(), "ADMIN"));
        } catch (Exception e) {
            log.error("Login error: {}", e.getMessage(), e);
            throw e;
        }
    }
}
