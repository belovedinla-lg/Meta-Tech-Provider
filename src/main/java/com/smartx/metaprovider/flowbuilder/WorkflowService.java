package com.smartx.metaprovider.flowbuilder;

import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.CustomerStatus;
import com.smartx.metaprovider.domain.Workflow;
import com.smartx.metaprovider.flowbuilder.dto.WorkflowRequest;
import com.smartx.metaprovider.flowbuilder.dto.WorkflowResponse;
import com.smartx.metaprovider.onboarding.exception.ResourceNotFoundException;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.WorkflowRepository;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class WorkflowService {

    private static final Set<String> VALID_ACTION_TYPES = Set.of(
            // Core backend types
            "SEND_TEXT_MESSAGE", "SEND_TEMPLATE_MESSAGE", "WEBHOOK_FORWARD",
            // Frontend node types — stored as-is in JSONB, executed by flow engine
            "textMessage", "buttonMessage", "mediaMessage", "listMessage",
            "templateMessage", "productMessage", "apiRequest", "condition",
            "delayWait", "tagUser", "assignAgent", "askQuestion",
            "captureEmailPhone", "locationPicker"
    );

    private final WorkflowRepository workflowRepository;
    private final CustomerRepository customerRepository;
    private final WabaAuthorizationService wabaAuthorizationService;

    @Transactional
    public WorkflowResponse createWorkflow(WorkflowRequest request) {
        validateActions(request.getActions());

        // Admins can create workflows for any wabaId.
        // If no customer record exists yet, create a placeholder so the FK is satisfied.
        Customer customer = customerRepository.findByWabaId(request.getWabaId())
                .orElseGet(() -> {
                    if (wabaAuthorizationService.isAdmin()) {
                        log.info("Admin creating workflow for wabaId={} — auto-creating placeholder customer", request.getWabaId());
                        return customerRepository.save(Customer.builder()
                                .businessName("Admin Managed")
                                .wabaId(request.getWabaId())
                                .phoneNumberId("")
                                .status(CustomerStatus.ACTIVE)
                                .build());
                    }
                    throw new ResourceNotFoundException("Customer not found for wabaId: " + request.getWabaId());
                });

        Workflow workflow = Workflow.builder()
                .customer(customer)
                .wabaId(request.getWabaId())
                .name(request.getName())
                .triggerType(request.getTriggerType())
                .triggerConfig(request.getTriggerConfig())
                .actions(request.getActions())
                .isActive(true)
                .build();

        return toResponse(workflowRepository.save(workflow));
    }

    @Transactional
    public WorkflowResponse updateWorkflow(UUID id, WorkflowRequest request) {
        validateActions(request.getActions());
        Workflow workflow = findById(id);
        workflow.setName(request.getName());
        workflow.setTriggerType(request.getTriggerType());
        workflow.setTriggerConfig(request.getTriggerConfig());
        workflow.setActions(request.getActions());
        return toResponse(workflowRepository.save(workflow));
    }

    @Transactional
    public WorkflowResponse patchStatus(UUID id, boolean isActive) {
        Workflow workflow = findById(id);
        workflow.setActive(isActive);
        return toResponse(workflowRepository.save(workflow));
    }

    @Transactional
    public void deleteWorkflow(UUID id) {
        Workflow workflow = findById(id);
        workflowRepository.delete(workflow);
    }

    public WorkflowResponse getWorkflow(UUID id) {
        return toResponse(findById(id));
    }

    public Page<WorkflowResponse> listWorkflows(String wabaId, Boolean isActive, Pageable pageable) {
        Page<Workflow> page;
        if (wabaId != null && isActive != null) {
            page = workflowRepository.findByWabaIdAndIsActive(wabaId, isActive, pageable);
        } else if (wabaId != null) {
            page = workflowRepository.findByWabaId(wabaId, pageable);
        } else {
            page = workflowRepository.findAll(pageable);
        }
        return page.map(this::toResponse);
    }

    private Workflow findById(UUID id) {
        return workflowRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Workflow not found: " + id));
    }

    private void validateActions(List<Map<String, Object>> actions) {
        for (Map<String, Object> action : actions) {
            String type = (String) action.get("type");
            if (type == null || !VALID_ACTION_TYPES.contains(type)) {
                throw new IllegalArgumentException(
                        "Invalid action type: '" + type + "'. Supported: " + VALID_ACTION_TYPES);
            }
        }
    }

    private WorkflowResponse toResponse(Workflow w) {
        return WorkflowResponse.builder()
                .id(w.getId())
                .wabaId(w.getWabaId())
                .name(w.getName())
                .triggerType(w.getTriggerType())
                .triggerConfig(w.getTriggerConfig())
                .actions(w.getActions())
                .isActive(w.isActive())
                .createdAt(w.getCreatedAt())
                .updatedAt(w.getUpdatedAt())
                .build();
    }
}
