package com.smartx.metaprovider.onboarding.exception;

public class DuplicateOnboardingException extends RuntimeException {
    public DuplicateOnboardingException(String wabaId) {
        super("WABA " + wabaId + " is already onboarded");
    }
}
