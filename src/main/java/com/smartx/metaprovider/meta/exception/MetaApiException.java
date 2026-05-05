package com.smartx.metaprovider.meta.exception;

public class MetaApiException extends RuntimeException {
    private final int statusCode;

    public MetaApiException(String message, int statusCode) {
        super(message);
        this.statusCode = statusCode;
    }

    public int getStatusCode() {
        return statusCode;
    }
}
