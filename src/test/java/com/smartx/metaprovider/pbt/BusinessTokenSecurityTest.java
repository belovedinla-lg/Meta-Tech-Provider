package com.smartx.metaprovider.pbt;

import com.smartx.metaprovider.domain.BusinessToken;
import com.smartx.metaprovider.domain.Customer;
import com.smartx.metaprovider.domain.CustomerStatus;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import net.jqwik.api.*;
import net.jqwik.api.constraints.NotBlank;
import net.jqwik.api.constraints.StringLength;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Feature: meta-whatsapp-tech-provider
 * Property 1: Business Token Never Appears in Plaintext
 * Validates: Requirements 4.6, 7.1
 *
 * For any Business_Token stored by the system, the raw database column value
 * must never equal the plaintext token, and the entity toString() must never
 * expose the plaintext token.
 */
@ExtendWith(SpringExtension.class)
@SpringBootTest
@ActiveProfiles("test")
class BusinessTokenSecurityTest {

    @Autowired
    private BusinessTokenRepository businessTokenRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    // Property 1: Business Token Never Appears in Plaintext
    @Property(tries = 50)
    void tokenIsNeverStoredAsPlaintext(@ForAll @NotBlank @StringLength(min = 10, max = 200) String plainToken) {
        // Arrange: create a customer and persist a token
        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Test Business")
                .wabaId("waba-pbt-" + System.nanoTime())
                .status(CustomerStatus.PENDING)
                .build());

        BusinessToken token = businessTokenRepository.save(BusinessToken.builder()
                .customer(customer)
                .accessToken(plainToken)
                .tokenType("Bearer")
                .build());

        // Assert 1: raw DB column must NOT equal plaintext
        String rawDbValue = jdbcTemplate.queryForObject(
                "SELECT access_token FROM business_token WHERE id = ?",
                String.class,
                token.getId());

        assertThat(rawDbValue)
                .as("Raw DB access_token column must not contain plaintext token")
                .isNotEqualTo(plainToken);

        // Assert 2: toString() must not expose plaintext
        String toStringOutput = token.toString();
        assertThat(toStringOutput)
                .as("BusinessToken.toString() must not expose plaintext token")
                .doesNotContain(plainToken)
                .contains("[REDACTED]");

        // Assert 3: decrypted value must round-trip correctly
        BusinessToken reloaded = businessTokenRepository.findById(token.getId()).orElseThrow();
        assertThat(reloaded.getAccessToken())
                .as("Decrypted token must match original plaintext")
                .isEqualTo(plainToken);

        // Cleanup
        businessTokenRepository.delete(token);
        customerRepository.delete(customer);
    }

    // Property 1b: Token must not appear in any log output (checked via toString)
    @Property(tries = 30)
    void tokenDoesNotLeakInEntityRepresentation(
            @ForAll @NotBlank @StringLength(min = 5, max = 100) String sensitiveToken) {

        Customer customer = customerRepository.save(Customer.builder()
                .businessName("Leak Test")
                .wabaId("waba-leak-" + System.nanoTime())
                .status(CustomerStatus.PENDING)
                .build());

        BusinessToken token = BusinessToken.builder()
                .customer(customer)
                .accessToken(sensitiveToken)
                .tokenType("Bearer")
                .build();

        // Simulate what a logger would see
        String logLine = "Saving token: " + token;
        assertThat(logLine)
                .as("Log output must not contain plaintext token")
                .doesNotContain(sensitiveToken);

        customerRepository.delete(customer);
    }
}
