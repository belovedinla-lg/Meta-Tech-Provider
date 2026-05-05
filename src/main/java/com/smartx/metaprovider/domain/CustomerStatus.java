package com.smartx.metaprovider.domain;

public enum CustomerStatus {
    /** Admin created the customer row but no WABA is connected yet. Owner has been invited. */
    CREATED,
    /** Embedded signup started; pipeline in progress (token exchange, phone register, webhook subscribe). */
    PENDING,
    /** Pipeline complete; WABA fully operational. */
    ACTIVE,
    /** Pipeline failed mid-onboarding. */
    FAILED
}
