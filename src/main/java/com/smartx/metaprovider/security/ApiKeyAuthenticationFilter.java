package com.smartx.metaprovider.security;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;

/**
 * Recognizes Authorization: Bearer wsk_… tokens and authenticates the request as
 * a synthetic principal scoped to the key's WABA. Runs alongside the JWT filter:
 * if neither matches, the request reaches the security chain unauthenticated.
 *
 * Roles granted: ROLE_API_KEY (so endpoints can be locked to API-key callers if needed).
 * The principal carries the key's wabaId so WabaAuthorizationService keeps working.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ApiKeyAuthenticationFilter extends OncePerRequestFilter {

    private final ApiKeyService apiKeyService;

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        // Skip if something else already authenticated the request (JWT filter ran first).
        if (SecurityContextHolder.getContext().getAuthentication() != null) {
            chain.doFilter(request, response);
            return;
        }

        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer wsk_")) {
            chain.doFilter(request, response);
            return;
        }

        String token = header.substring("Bearer ".length());
        var maybe = apiKeyService.verify(token);
        if (maybe.isEmpty()) {
            chain.doFilter(request, response);
            return;
        }

        var key = maybe.get();
        // We use email field of MetaUserDetails to carry "api-key:<id>" for audit logs.
        // Authorities mirror what a WABA_OWNER has so existing WABA-scoped endpoints work.
        List<SimpleGrantedAuthority> authorities = List.of(
                new SimpleGrantedAuthority("ROLE_API_KEY"),
                new SimpleGrantedAuthority("ROLE_WABA_OWNER")
        );
        MetaUserDetails principal = new MetaUserDetails(
                "api-key:" + key.getId(), key.getWabaId(), authorities);
        UsernamePasswordAuthenticationToken auth =
                new UsernamePasswordAuthenticationToken(principal, null, authorities);
        SecurityContextHolder.getContext().setAuthentication(auth);
        chain.doFilter(request, response);
    }
}
