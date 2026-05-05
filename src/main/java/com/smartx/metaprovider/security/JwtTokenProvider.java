package com.smartx.metaprovider.security;

import com.smartx.metaprovider.config.AppProperties;
import io.jsonwebtoken.*;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.Date;
import java.util.List;

@Slf4j
@Component
public class JwtTokenProvider {

    private final SecretKey signingKey;
    private final long expirationMs;

    public JwtTokenProvider(AppProperties props) {
        this.signingKey = Keys.hmacShaKeyFor(
                props.getSecurity().getJwtSecret().getBytes(StandardCharsets.UTF_8));
        this.expirationMs = props.getSecurity().getJwtExpirationMs();
    }

    public String generateToken(String username, List<String> roles, String wabaId) {
        return Jwts.builder()
                .subject(username)
                .claim("roles", roles)
                .claim("wabaId", wabaId)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + expirationMs))
                .signWith(signingKey)
                .compact();
    }

    /**
     * Mint a short-lived (1-hour) token an admin can use to impersonate the owner
     * of a given WABA. Subject stays the admin's email so audit logs show the
     * real actor; we add roles=WABA_OWNER + the target wabaId so the impersonator
     * can do everything an owner can. The "impersonating" + "originalSub" claims
     * let the UI render a banner and let backend code distinguish if needed.
     */
    public String generateImpersonationToken(String adminEmail, String targetWabaId) {
        long oneHourMs = 60L * 60L * 1000L;
        return Jwts.builder()
                .subject(adminEmail)
                .claim("roles", List.of("WABA_OWNER"))
                .claim("wabaId", targetWabaId)
                .claim("impersonating", true)
                .claim("originalSub", adminEmail)
                .issuedAt(new Date())
                .expiration(new Date(System.currentTimeMillis() + oneHourMs))
                .signWith(signingKey)
                .compact();
    }

    public Claims extractClaims(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }

    public boolean validateToken(String token) {
        try {
            extractClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            log.warn("Invalid JWT token: {}", e.getMessage());
            return false;
        }
    }

    public String getUsername(String token) {
        return extractClaims(token).getSubject();
    }

    @SuppressWarnings("unchecked")
    public List<String> getRoles(String token) {
        return (List<String>) extractClaims(token).get("roles");
    }

    public String getWabaId(String token) {
        return (String) extractClaims(token).get("wabaId");
    }
}
