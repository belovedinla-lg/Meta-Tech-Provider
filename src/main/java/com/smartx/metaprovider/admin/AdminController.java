package com.smartx.metaprovider.admin;

import com.smartx.metaprovider.admin.dto.CustomerSummaryDto;
import com.smartx.metaprovider.repository.CustomerRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin")
@RequiredArgsConstructor
public class AdminController {

    private final CustomerRepository customerRepository;

    @GetMapping("/customers")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Page<CustomerSummaryDto>> listCustomers(Pageable pageable) {
        return ResponseEntity.ok(customerRepository.findAllWithWorkflowCount(pageable));
    }
}
