package com.smartx.metaprovider.flowengine;

/**
 * Outcome of a single action.
 *  CONTINUE     - move on to the next step (linear) or follow `nextId` (graph).
 *  PAUSE        - suspend the run; the next inbound message resumes it.
 *  BRANCH_TRUE  - condition evaluated true; engine follows `nextTrueId`.
 *  BRANCH_FALSE - condition evaluated false; engine follows `nextFalseId`.
 */
public enum ActionResult {
    CONTINUE,
    PAUSE,
    BRANCH_TRUE,
    BRANCH_FALSE
}
