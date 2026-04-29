package com.smartx.metaprovider.flowengine;

import com.smartx.metaprovider.domain.Workflow;
import com.smartx.metaprovider.domain.WebhookEvent;
import com.smartx.metaprovider.domain.WebhookProcessingStatus;
import com.smartx.metaprovider.repository.WebhookEventRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class FlowEngine {

    private final WorkflowRepository workflowRepository;
    private final WebhookEventRepository webhookEventRepository;
    private final TriggerEvaluator triggerEvaluator;
    private final ActionExecutor actionExecutor;

    public void process(WebhookEvent event) {
        List<Workflow> activeWorkflows = workflowRepository
                .findByWabaIdAndIsActive(event.getWabaId(), true);

        log.info("[FLOW_ENGINE] Processing event id={} wabaId={} activeWorkflows={}",
                event.getId(), event.getWabaId(), activeWorkflows.size());

        boolean anyMatched = false;
        for (Workflow workflow : activeWorkflows) {
            boolean matched = triggerEvaluator.evaluate(workflow, event);
            log.info("[FLOW_ENGINE] workflowId={} triggerType={} eventId={} matched={}",
                    workflow.getId(), workflow.getTriggerType(), event.getId(), matched);

            if (matched) {
                anyMatched = true;
                actionExecutor.execute(workflow.getId(), workflow.getActions(), event);
            }
        }

        event.setProcessingStatus(WebhookProcessingStatus.PROCESSED);
        event.setProcessedAt(Instant.now());
        webhookEventRepository.save(event);
    }
}
