package com.smartx.metaprovider.integration;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.client.WireMock;
import com.smartx.metaprovider.domain.OnboardingStatus;
import com.smartx.metaprovider.repository.BusinessTokenRepository;
import com.smartx.metaprovider.repository.CustomerRepository;
import com.smartx.metaprovider.repository.OnboardingRecordRepository;
import com.smartx.metaprovider.security.JwtTokenProvider;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Integration Test 15.1: Full Onboarding Pipeline
 * Requirements: 4.1–4.5, 5.1–5.3, 6.1–6.2, 18.2
 *
 * Tests:
 * 1. Happy path: POST /api/v1/onboarding/callback → COMPLETED, token encrypted in DB
 * 2. Idempotency: same request twice with same key → identical response, pipeline called once
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class OnboardingPipelineIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JwtTokenProvider jwtTokenProvider;

    @Autowired
    private OnboardingRecordRepository onboardingRecordRepository;

    @Autowired
    private BusinessTokenRepository businessTokenRepository;

    @Autowired
    private CustomerRepository customerRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private static WireMockServer wireMockServer;

    @BeforeAll
    static void startWireMock() {
        wireMockServer = new WireMockServer(wireMockConfig().port(9090));
        wireMockServer.start();
        WireMock.configureFor("localhost", 9090);
    }

    @AfterAll
    static void stopWireMock() {
        wireMockServer.stop();
    }

    @BeforeEach
    void setupStubs() {
        wireMockServer.resetAll();

        // Stub: token exchange
        wireMockServer.stubFor(WireMock.post(urlPathMatching("/v19.0/oauth/access_token"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody("{\"access_token\":\"EAAtest123\",\"token_type\":\"Bearer\"}")));

        // Stub: phone registration
        wireMockServer.stubFor(WireMock.post(urlPathMatching("/v19.0/.*/register"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody("{\"success\":true}")));

        // Stub: webhook subscription
        wireMockServer.stubFor(WireMock.post(urlPathMatching("/v19.0/.*/subscribed_apps"))
                .willReturn(aResponse()
                        .withStatus(200)
                        .withHeader("Content-Type", "application/json")
                        .withBody("{\"success\":true}")));
    }

    @Test
    @Order(1)
    void happyPath_onboardingCompletesAndTokenIsEncryptedInDb() throws Exception {
        String wabaId = "waba-it-" + System.nanoTime();
        String adminToken = jwtTokenProvider.generateToken("admin", List.of("ADMIN"), null);

        Map<String, String> requestBody = Map.of(
                "wabaId", wabaId,
                "phoneNumberId", "phone-it-123",
                "code", "test-code-" + UUID.randomUUID(),
                "businessName", "Integration Test Business"
        );

        MvcResult result = mockMvc.perform(post("/api/v1/onboarding/callback")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(requestBody)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.wabaId").value(wabaId))
                .andReturn();

        // Assert: onboarding record status is COMPLETED
        var record = onboardingRecordRepository
                .findTopByWabaIdOrderByCreatedAtDesc(wabaId).orElseThrow();
        assertThat(record.getStatus()).isEqualTo(OnboardingStatus.COMPLETED);

        // Assert: business token is stored encrypted (raw DB value != plaintext)
        var customer = customerRepository.findByWabaId(wabaId).orElseThrow();
        var token = businessTokenRepository.findTopByCustomerOrderByCreatedAtDesc(customer).orElseThrow();

        String rawDbToken = jdbcTemplate.queryForObject(
                "SELECT access_token FROM business_token WHERE id = ?",
                String.class, token.getId());

        assertThat(rawDbToken)
                .as("Token must be encrypted in DB")
                .isNotEqualTo("EAAtest123")
                .isNotBlank();

        // Assert: decrypted value is correct
        assertThat(token.getAccessToken()).isEqualTo("EAAtest123");
    }

    @Test
    @Order(2)
    void idempotency_sameKeyReturnsSameResponseAndPipelineCalledOnce() throws Exception {
        String wabaId = "waba-idem-it-" + System.nanoTime();
        String idempotencyKey = UUID.randomUUID().toString();
        String adminToken = jwtTokenProvider.generateToken("admin", List.of("ADMIN"), null);

        Map<String, String> requestBody = Map.of(
                "wabaId", wabaId,
                "phoneNumberId", "phone-idem-456",
                "code", "test-code-" + UUID.randomUUID(),
                "businessName", "Idempotency Test"
        );

        // First call
        MvcResult first = mockMvc.perform(post("/api/v1/onboarding/callback")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(requestBody)))
                .andExpect(status().isCreated())
                .andReturn();

        // Second call with same key
        MvcResult second = mockMvc.perform(post("/api/v1/onboarding/callback")
                        .header("Authorization", "Bearer " + adminToken)
                        .header("Idempotency-Key", idempotencyKey)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(requestBody)))
                .andExpect(status().isCreated())
                .andReturn();

        // Assert: same wabaId in both responses
        Map<?, ?> firstBody = objectMapper.readValue(first.getResponse().getContentAsString(), Map.class);
        Map<?, ?> secondBody = objectMapper.readValue(second.getResponse().getContentAsString(), Map.class);
        assertThat(secondBody.get("wabaId")).isEqualTo(firstBody.get("wabaId"));
        assertThat(secondBody.get("onboardingId")).isEqualTo(firstBody.get("onboardingId"));

        // Assert: Meta token exchange stub was called only once
        wireMockServer.verify(1, postRequestedFor(urlPathMatching("/v19.0/oauth/access_token")));
    }
}
