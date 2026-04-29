package com.smartx.metaprovider.security;

import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

@Slf4j
@Service
public class WabaAuthorizationService {

    public void assertAccess(String resourceWabaId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new AccessDeniedException("Not authenticated");
        }

        boolean isAdmin = auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
        if (isAdmin) return;

        if (auth.getPrincipal() instanceof MetaUserDetails userDetails) {
            String userWabaId = userDetails.getWabaId();
            if (!resourceWabaId.equals(userWabaId)) {
                log.warn("Authorization failure: user={} attempted access to wabaId={} but owns wabaId={}",
                        userDetails.getUsername(), resourceWabaId, userWabaId);
                throw new AccessDeniedException(
                        "Access denied: you do not have permission to access WABA " + resourceWabaId);
            }
        } else {
            throw new AccessDeniedException("Access denied");
        }
    }

    public String getCurrentWabaId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof MetaUserDetails userDetails) {
            return userDetails.getWabaId();
        }
        return null;
    }

    public boolean isAdmin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> a.getAuthority().equals("ROLE_ADMIN"));
    }
}
