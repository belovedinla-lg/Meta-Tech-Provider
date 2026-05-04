package com.smartx.metaprovider.flowbuilder;

import com.smartx.metaprovider.flowbuilder.dto.WorkflowRequest;
import com.smartx.metaprovider.flowbuilder.dto.WorkflowResponse;
import com.smartx.metaprovider.security.WabaAuthorizationService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workflows")
@RequiredArgsConstructor
public class WorkflowController {

    private final WorkflowService workflowService;
    private final WabaAuthorizationService wabaAuthorizationService;

    @PostMapping
    public ResponseEntity<WorkflowResponse> create(@Valid @RequestBody WorkflowRequest request) {
        wabaAuthorizationService.assertAccess(request.getWabaId());
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.createWorkflow(request));
    }

    @GetMapping
    public ResponseEntity<Page<WorkflowResponse>> list(
            @RequestParam(required = false) String wabaId,
            @RequestParam(required = false) Boolean isActive,
            Pageable pageable) {
        if (wabaId != null) wabaAuthorizationService.assertAccess(wabaId);
        return ResponseEntity.ok(workflowService.listWorkflows(wabaId, isActive, pageable));
    }

    @GetMapping("/{id}")
    public ResponseEntity<WorkflowResponse> get(@PathVariable UUID id) {
        WorkflowResponse response = workflowService.getWorkflow(id);
        wabaAuthorizationService.assertAccess(response.getWabaId());
        return ResponseEntity.ok(response);
    }

    @PutMapping("/{id}")
    public ResponseEntity<WorkflowResponse> update(
            @PathVariable UUID id,
            @Valid @RequestBody WorkflowRequest request) {
        wabaAuthorizationService.assertAccess(request.getWabaId());
        return ResponseEntity.ok(workflowService.updateWorkflow(id, request));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<WorkflowResponse> patchStatus(
            @PathVariable UUID id,
            @RequestBody Map<String, Boolean> body) {
        WorkflowResponse existing = workflowService.getWorkflow(id);
        wabaAuthorizationService.assertAccess(existing.getWabaId());
        boolean isActive = Boolean.TRUE.equals(body.get("isActive"));
        return ResponseEntity.ok(workflowService.patchStatus(id, isActive));
    }

    @PostMapping("/{id}/duplicate")
    public ResponseEntity<WorkflowResponse> duplicate(@PathVariable UUID id) {
        WorkflowResponse existing = workflowService.getWorkflow(id);
        wabaAuthorizationService.assertAccess(existing.getWabaId());
        return ResponseEntity.status(HttpStatus.CREATED).body(workflowService.duplicateWorkflow(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable UUID id) {
        WorkflowResponse existing = workflowService.getWorkflow(id);
        wabaAuthorizationService.assertAccess(existing.getWabaId());
        workflowService.deleteWorkflow(id);
        return ResponseEntity.noContent().build();
    }
}
