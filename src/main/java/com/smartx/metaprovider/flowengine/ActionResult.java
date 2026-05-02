package com.smartx.metaprovider.flowengine;

/** Outcome of executing a single action. PAUSE means the engine should suspend
 *  the run after this step (e.g. askQuestion is awaiting an answer). */
public enum ActionResult {
    CONTINUE,
    PAUSE
}
