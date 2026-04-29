package com.smartx.metaprovider.webhook.exception;

public class SignatureValidationException extends RuntimeException {
    public SignatureValidationException(String message) {
        super(message);
    }
}
