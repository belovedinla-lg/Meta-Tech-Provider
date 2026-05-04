package com.smartx.metaprovider.flowengine;

import com.smartx.metaprovider.flowengine.dto.ApiRequestTestRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Lets flow authors dry-run an apiRequest config from the builder UI without
 * having to publish the flow and send a real WhatsApp message. The response
 * is returned verbatim so the UI can render it and suggest variable paths.
 */
@RestController
@RequestMapping("/api/v1/flow-test")
@RequiredArgsConstructor
public class FlowTestController {

    private final ApiRequestRunner apiRequestRunner;

    @PostMapping("/api-request")
    @PreAuthorize("hasAnyRole('ADMIN','WABA_OWNER','WABA_AGENT')")
    public ResponseEntity<ApiRequestRunner.Result> testApiRequest(
            @Valid @RequestBody ApiRequestTestRequest request) {
        return ResponseEntity.ok(apiRequestRunner.run(
                request.getMethod(), request.getUrl(),
                request.getHeaders(), request.getBody()));
    }
}
