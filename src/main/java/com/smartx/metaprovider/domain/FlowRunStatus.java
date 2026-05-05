package com.smartx.metaprovider.domain;

public enum FlowRunStatus {
    RUNNING,
    WAITING_FOR_INPUT,
    WAITING_DELAY,
    COMPLETED,
    FAILED,
    ABANDONED
}
