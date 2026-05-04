# Implementation Plan: Meta WhatsApp Tech Provider

## Overview

Incremental build of the Spring Boot Tech Provider platform. Each task produces working, integrated code. Tasks build on each other from project skeleton → data layer → security → Meta integration → onboarding → webhooks → flow engine → cross-cutting concerns → tests → CI/CD.

## Tasks

- [x] 1. Project scaffolding and configuration
  - [x] 1.1 Initialize Maven project with Spring Boot parent POM
    - Add dependencies: `spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `spring-boot-starter-security`, `spring-boot-starter-actuator`, `spring-boot-starter-validation`, `flyway-core`, `postgresql`, `jjwt`, `micrometer-registry-prometheus`, `jqwik`, `spring-boot-testcontainers`, `wiremock-spring-boot`
    - Create `src/main/resources/application.yml` with placeholder env-var bindings for `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `META_APP_ID`, `META_APP_SECRET`, `TOKEN_ENCRYPTION_KEY`, `JWT_SECRET`, `WEBHOOK_VERIFY_TOKEN`, `GRAPH_API_VERSION`
    - _Requirements: 20.1, 20.2_
  - [x] 1.2 Create Spring Boot profiles (`dev`, `staging`, `prod`)
    - Add `application-dev.yml`, `application-staging.yml`, `application-prod.yml` with profile-specific datasource and feature-flag properties
    - Add `FeatureFlags` `@ConfigurationProperties` class with boolean fields `flowBuilderEnabled`, `embeddedSignupEnabled`
    - _Requirements: 20.1, 20.3_
  - [x] 1.3 Implement `RequiredEnvValidator` startup bean
    - Create `RequiredEnvValidator implements ApplicationListener<ApplicationReadyEvent>` that checks all 9 required env vars and throws `IllegalStateException` with a descriptive message listing missing vars
    - _Requirements: 20.5_

- [x] 2. Database schema via Flyway migrations
  - [x] 2.1 Create migration `V1__create_customer.sql`
    - DDL for `customer` table with UUID PK, `business_name`, `waba_id UNIQUE`, `phone_number_id`, `status CHECK`, `created_at`, `updated_at`
    - _Requirements: 7.4, 7.5_
  - [x] 2.2 Create migration `V2__create_business_token.sql`
    - DDL for `business_token` table with FK to `customer`, encrypted `access_token TEXT`, `token_type`, `expires_at`, `created_at`
    - _Requirements: 7.1, 4.3_
  - [x] 2.3 Create migration `V3__create_onboarding_record.sql`
    - DDL for `onboarding_record` with FK to `customer`, `status VARCHAR(50)`, `error_detail`, `retry_count`, `idempotency_key`, timestamps
    - _Requirements: 8.2, 7.6_
  - [x] 2.4 Create migration `V4__create_workflow.sql`
    - DDL for `workflow` with FK to `customer`, `trigger_type CHECK`, `trigger_config JSONB`, `actions JSONB`, `is_active`, timestamps; add index `idx_workflow_waba_active`
    - _Requirements: 12.4, 12.6_
  - [x] 2.5 Create migration `V5__create_webhook_event.sql`
    - DDL for `webhook_event` with nullable FK to `customer`, `processing_status CHECK`, `payload JSONB`, timestamps; add index `idx_webhook_event_waba`
    - _Requirements: 9.4, 11.1_
  - [x] 2.6 Create migration `V6__create_onboarding_event_log_and_idempotency.sql`
    - DDL for `onboarding_event_log` with `outcome CHECK`, index `idx_onboarding_log_waba`; DDL for `idempotency_record` with `UNIQUE idempotency_key`, `expires_at`, index `idx_idempotency_key`
    - _Requirements: 16.2, 18.3_

- [x] 3. JPA entities and repositories
  - [x] 3.1 Create `Customer`, `BusinessToken`, `OnboardingRecord` entities
    - Annotate with `@Entity`, `@Table`, `@Id`, `@GeneratedValue(strategy = UUID)`, `@ManyToOne`/`@OneToMany` as appropriate
    - Add `TokenEncryptionConverter implements AttributeConverter<String, String>` using AES-256-GCM; apply `@Convert` on `BusinessToken.accessToken`
    - _Requirements: 7.1, 7.4_
  - [x] 3.2 Create `Workflow`, `WebhookEvent`, `OnboardingEventLog`, `IdempotencyRecord` entities
    - Map `triggerConfig` and `actions` fields as `@Column(columnDefinition = "jsonb")` with a `JsonbConverter`
    - _Requirements: 12.4, 9.4, 16.2, 18.3_
  - [x] 3.3 Create Spring Data JPA repositories
    - `CustomerRepository`: `findByWabaId(String wabaId)`
    - `OnboardingRecordRepository`: `findByWabaIdAndIdempotencyKey`, `findTopByWabaIdOrderByCreatedAtDesc`
    - `WorkflowRepository`: `findByWabaIdAndIsActive(String wabaId, boolean isActive)`, paginated `findByWabaId`
    - `WebhookEventRepository`: paginated query by `wabaId`, `eventType`, `processingStatus`, date range
    - `IdempotencyRecordRepository`: `findByIdempotencyKeyAndExpiresAtAfter`
    - `OnboardingEventLogRepository`: `findByWabaIdOrderByCreatedAtDesc` (paginated)
    - _Requirements: 13.1, 11.5, 18.3_

- [x] 4. Security configuration
  - [x] 4.1 Implement JWT utility class
    - `JwtTokenProvider`: `generateToken(UserDetails)`, `validateToken(String)`, `extractClaims(String)` — sign/verify with `JWT_SECRET` env var; include `wabaId` and `roles` in claims
    - _Requirements: 19.1, 7.2_
  - [x] 4.2 Implement Spring Security filter chain
    - `SecurityConfig extends WebSecurityConfigurerAdapter` (or `SecurityFilterChain` bean): permit `GET /api/v1/webhooks/meta` and `GET /actuator/health`; require JWT for all other endpoints
    - `JwtAuthenticationFilter extends OncePerRequestFilter`: extract and validate JWT, populate `SecurityContextHolder`
    - _Requirements: 19.1, 19.2_
  - [x] 4.3 Implement RBAC and WABA isolation
    - Enable `@EnableMethodSecurity`; annotate admin-only endpoints with `@PreAuthorize("hasRole('ADMIN')")`
    - Create `WabaAuthorizationService.assertAccess(String resourceWabaId)`: compare against JWT claim `wabaId`; throw `AccessDeniedException` with audit log on mismatch
    - _Requirements: 19.3, 19.4, 19.5, 19.6_

- [x] 5. Meta Integration Layer
  - [x] 5.1 Define `MetaApiClient` interface and DTOs
    - Interface with methods: `exchangeToken`, `registerPhoneNumber`, `subscribeWebhook`, `sendTextMessage`, `sendTemplateMessage`
    - DTOs: `BusinessToken`, `MessageResponse`, `TemplateConfig`
    - Typed exceptions: `TokenExpiredException`, `MetaApiException`, `DuplicateRegistrationException`
    - _Requirements: 4.1, 5.1, 6.1, 15.4, 15.5_
  - [x] 5.2 Implement `MetaApiClientImpl` with retry and logging
    - Use `RestTemplate` or `WebClient`; inject `GRAPH_API_VERSION` and `META_APP_SECRET` from env
    - Wrap each call in a retry loop (max 3, exponential backoff 1s/2s/4s) using Spring Retry or manual loop
    - Log every call at INFO: `[META_API] endpoint={} status={} latencyMs={}`
    - Map `already_registered` error code to `DuplicateRegistrationException`; map expired-code errors to `TokenExpiredException`
    - _Requirements: 4.2, 4.5, 5.4, 6.3, 17.5_

- [x] 6. Onboarding Service and Controller
  - [x] 6.1 Implement `OnboardingService` state machine
    - Method `initiateOnboarding(OnboardingRequest)`: create `Customer` + `OnboardingRecord(INITIATED)`, emit event log entry
    - Method `executeOnboardingPipeline(OnboardingRecord)`: call `MetaApiClient.exchangeToken` → persist `BusinessToken` → `registerPhoneNumber` → `subscribeWebhook`; update `OnboardingRecord.status` atomically after each step; emit `OnboardingEventLog` entry per transition
    - Handle `DuplicateRegistrationException` from phone registration as success (advance to `PHONE_REGISTERED`)
    - Handle `TokenExpiredException` → set status `TOKEN_EXCHANGE_FAILED`, return 422
    - Handle `MetaApiException` after retries → set appropriate `*_FAILED` status, return 502
    - _Requirements: 4.1–4.5, 5.1–5.4, 6.1–6.3, 8.2, 8.3, 16.1_
  - [x] 6.2 Implement idempotency check in `OnboardingService`
    - Before executing pipeline: look up `IdempotencyRecord` by key; if found and not expired, return cached response
    - After successful execution: persist `IdempotencyRecord(key, responseBody, expiresAt = now+24h)`
    - If WABA already has `COMPLETED` record and no idempotency key: throw `DuplicateOnboardingException` (→ 409)
    - _Requirements: 7.6, 18.2, 18.3, 18.4_
  - [x] 6.3 Implement `OnboardingController`
    - `GET /api/v1/onboarding/init` → return `{ appId, configId, permissionScopes }` from env config (no auth required)
    - `POST /api/v1/onboarding/callback` → validate request body (`@Valid`), extract `Idempotency-Key` header, delegate to `OnboardingService`; return 201
    - `GET /api/v1/onboarding/{wabaId}/status` → call `WabaAuthorizationService.assertAccess`; return full diagnostics for ADMIN, trimmed response for BUSINESS_CUSTOMER
    - `GET /api/v1/onboarding/{wabaId}/events` → `@PreAuthorize("hasRole('ADMIN')")`, return paginated `OnboardingEventLog`
    - _Requirements: 8.1, 8.4, 8.5, 8.6, 16.3_

- [x] 7. Webhook Handler and Controller
  - [x] 7.1 Implement HMAC signature validator
    - `HmacSignatureValidator`: compute `HMAC-SHA256(APP_SECRET, rawBody)`, compare with `X-Hub-Signature-256` header using constant-time comparison; throw `SignatureValidationException` on mismatch
    - _Requirements: 9.3_
  - [x] 7.2 Implement `WebhookHandlerService`
    - Persist raw payload to `WebhookEvent(RECEIVED)` immediately after signature validation
    - Parse event type from JSON; update `WebhookEvent` with `eventType` and `routingDestination`
    - Route `messages` events to `FlowEngine.process(event)` asynchronously (`@Async`)
    - Route `message_status` / `account_update` to logging subsystem
    - On parse failure: set `WebhookEvent.processingStatus = PARSE_FAILED`, log WARNING with raw payload
    - _Requirements: 9.2, 9.4, 9.6, 10.1–10.6_
  - [x] 7.3 Implement `WebhookController`
    - `GET /api/v1/webhooks/meta` — verify `hub.verify_token` against `WEBHOOK_VERIFY_TOKEN` env var; return `hub.challenge` as plain text (200) or 403
    - `POST /api/v1/webhooks/meta` — read raw body as `byte[]`, validate HMAC, delegate to `WebhookHandlerService`, always return 200 within 5s
    - `GET /api/v1/webhooks/events` — `@PreAuthorize("hasRole('ADMIN')")`, paginated query with filters
    - _Requirements: 9.1, 9.2, 9.3, 9.5, 11.5_

- [x] 8. Flow Builder Engine (CRUD)
  - [x] 8.1 Implement `WorkflowService`
    - `createWorkflow(WorkflowRequest)`: validate `triggerType` and all `action.type` values against allowed enums; persist with `isActive=true`; throw `ValidationException` (→ 400) on invalid types
    - `updateWorkflow(id, WorkflowRequest)`: same validation; update `updatedAt`; throw `ResourceNotFoundException` (→ 404) if not found
    - `patchWorkflowStatus(id, boolean isActive)`: update `isActive` field only
    - `deleteWorkflow(id)`: hard delete; 404 if not found
    - `getWorkflow(id)`: 404 if not found
    - `listWorkflows(wabaId, isActive, pageable)`: paginated
    - _Requirements: 12.1–12.6, 13.1–13.5, 14.1–14.6_
  - [x] 8.2 Implement `WorkflowController`
    - `POST /api/v1/workflows` → 201 with full workflow response
    - `GET /api/v1/workflows` → paginated list
    - `GET /api/v1/workflows/{id}` → 200 or 404
    - `PUT /api/v1/workflows/{id}` → 200 or 404
    - `PATCH /api/v1/workflows/{id}/status` → 200 or 404
    - `DELETE /api/v1/workflows/{id}` → 204 or 404
    - Apply `WabaAuthorizationService.assertAccess` on all endpoints
    - _Requirements: 12.1, 13.2, 13.3, 14.1, 14.4_

- [x] 9. Flow Engine (trigger evaluation and action execution)
  - [x] 9.1 Implement `TriggerEvaluator`
    - `evaluate(Workflow workflow, WebhookEvent event) → boolean`
    - For `KEYWORD_MATCH`: `keyword.trim().equalsIgnoreCase(messageBody.trim())`
    - For `MESSAGE_RECEIVED`: always true when event type is `messages`
    - For `ACCOUNT_STATUS_CHANGE`: match on `account_update` event type
    - _Requirements: 15.1, 15.2_
  - [x] 9.2 Implement `ActionExecutor`
    - `execute(List<Action> actions, WebhookEvent event, String accessToken)`: iterate actions in order; call `MetaApiClient.sendTextMessage` or `sendTemplateMessage`; on failure retry up to 3 times with exponential backoff; log `[FLOW_ENGINE] workflowId={} actionType={} outcome={} error={}`
    - _Requirements: 15.3, 15.4, 15.5, 15.6, 15.8_
  - [x] 9.3 Implement `FlowEngine`
    - `process(WebhookEvent event)`: load all `ACTIVE` workflows for `event.wabaId`; for each, call `TriggerEvaluator.evaluate`; if true, call `ActionExecutor.execute`; update `WebhookEvent.processingStatus` to `PROCESSED` or `FAILED`; log evaluation result per requirement 15.8
    - _Requirements: 15.1, 15.7, 15.8_

- [x] 10. Idempotency filter
  - [x] 10.1 Implement `IdempotencyFilter extends OncePerRequestFilter`
    - Extract `Idempotency-Key` header; if present, look up `IdempotencyRecord` where `key = header AND expiresAt > now()`
    - If found: write cached `responseBody` directly to `HttpServletResponse` and return (skip filter chain)
    - If not found: wrap response in `CachingResponseWrapper`, proceed through filter chain, then persist `IdempotencyRecord(key, responseBody, expiresAt=now+24h)`
    - Apply only to `POST /api/v1/onboarding/**`
    - _Requirements: 18.2, 18.3_

- [x] 11. Global exception handler
  - Implement `GlobalExceptionHandler extends ResponseEntityExceptionHandler` annotated with `@RestControllerAdvice`
  - Map: `TokenExpiredException` → 422, `MetaApiException` → 502, `ResourceNotFoundException` → 404, `DuplicateOnboardingException` → 409, `AccessDeniedException` → 403, `SignatureValidationException` → 403, `ConstraintViolationException` / `MethodArgumentNotValidException` → 400, `AuthenticationException` → 401
  - All error responses use a consistent `{ "error": "...", "message": "...", "timestamp": "..." }` body
  - _Requirements: 18.5_

- [x] 12. Monitoring, metrics, and scheduled jobs
  - [x] 12.1 Configure Spring Boot Actuator and Micrometer
    - Expose `health` and `metrics` endpoints; add custom `HealthIndicator` for Meta API reachability (ping Graph API root)
    - Register `MeterRegistry` counter `onboarding.token_exchange.failures` incremented on each `TOKEN_EXCHANGE_FAILED` transition
    - _Requirements: 17.1, 17.2_
  - [x] 12.2 Implement token exchange failure rate monitor
    - `@Scheduled(fixedDelay = 300_000)` method in `OnboardingMetricsService`: compute failure rate from counter over last 5 minutes; if > 10%, log `WARN [ALERT] token exchange failure rate={}%`
    - _Requirements: 17.3_
  - [x] 12.3 Implement scheduled purge jobs
    - `WebhookEventPurgeJob`: `@Scheduled(cron = "0 0 2 * * *")` — delete `webhook_event` records where `created_at < now() - 90 days`
    - `OnboardingEventLogPurgeJob`: `@Scheduled(cron = "0 0 3 * * *")` — delete `onboarding_event_log` records where `created_at < now() - 1 year`
    - `IdempotencyRecordPurgeJob`: `@Scheduled(cron = "0 0 4 * * *")` — delete `idempotency_record` records where `expires_at < now()`
    - _Requirements: 11.4, 16.4_

- [x] 13. Checkpoint — wire everything together and verify compilation
  - Ensure all Spring beans are wired (no missing `@Autowired` / constructor injection targets)
  - Run `mvn compile` and confirm zero compilation errors
  - Ensure all tests pass, ask the user if questions arise.

- [x] 14. Property-based tests (jqwik)
  - [x] 14.1 Write property test for Business Token never plaintext (Property 1)
    - `BusinessTokenSecurityTest`: generate arbitrary token strings, persist via `BusinessToken` entity, read back raw DB column value and scan application log output — assert neither contains the plaintext token
    - **Property 1: Business Token Never Appears in Plaintext**
    - **Validates: Requirements 4.6, 7.1**
  - [ ] 14.2 Write property test for idempotency (Property 2)
    - `IdempotencyServiceTest`: generate arbitrary `OnboardingRequest` payloads and UUID keys; submit twice; assert second response body equals first and `OnboardingService.executeOnboardingPipeline` was called exactly once
    - **Property 2: Idempotency — Repeated Requests Return Identical Responses**
    - **Validates: Requirements 7.6, 18.2**
  - [x] 14.3 Write property test for webhook signature rejection (Property 3)
    - `WebhookHandlerTest`: generate arbitrary payloads and tampered/missing `X-Hub-Signature-256` values; assert HTTP 403 and zero `WebhookEvent` rows persisted
    - **Property 3: Webhook Signature Rejection**
    - **Validates: Requirements 9.3**
  - [ ] 14.4 Write property test for webhook routing correctness (Property 4)
    - `WebhookRouterTest`: generate valid payloads with arbitrary `entry[].changes[].value.messages` or `statuses` arrays; assert routing destination equals `FLOW_ENGINE` for `messages` and `LOGGING` for `message_status`/`account_update`
    - **Property 4: Webhook Event Routing Correctness**
    - **Validates: Requirements 10.3, 10.4**
  - [ ] 14.5 Write property test for workflow validation invariant (Property 5)
    - `WorkflowValidationTest`: generate arbitrary `triggerType` and `action.type` strings; assert that any value outside the allowed enum sets returns HTTP 400 and no row is inserted
    - **Property 5: Workflow Validation Invariant**
    - **Validates: Requirements 12.2, 12.3, 14.2**
  - [x] 14.6 Write property test for INACTIVE workflows not evaluated (Property 6)
    - `FlowEngineTest`: generate mixed sets of active/inactive workflows for a WABA; process a `messages` event; assert `ActionExecutor.execute` is never called for any workflow where `isActive = false`
    - **Property 6: INACTIVE Workflows Are Never Evaluated**
    - **Validates: Requirements 14.5, 15.1**
  - [x] 14.7 Write property test for KEYWORD_MATCH case-insensitivity (Property 7)
    - `TriggerEvaluatorTest`: generate arbitrary `keyword` and `messageBody` strings; assert `evaluate` returns true iff `keyword.trim().equalsIgnoreCase(messageBody.trim())`
    - **Property 7: KEYWORD_MATCH Is Case-Insensitive**
    - **Validates: Requirements 15.2**
  - [ ] 14.8 Write property test for RBAC WABA isolation (Property 8)
    - `RbacAuthorizationTest`: generate arbitrary pairs of WABA IDs `W` and `W'` where `W ≠ W'`; authenticate as `BUSINESS_CUSTOMER` with `wabaId=W`; attempt to access resources for `W'`; assert HTTP 403 and no data returned
    - **Property 8: RBAC — Business_Customer Cannot Access Other WABA Resources**
    - **Validates: Requirements 7.3, 19.3, 19.5, 8.6**
  - [x]* 14.9 Write property test for duplicate phone registration as success (Property 9)
    - `PhoneRegistrationServiceTest`: stub `MetaApiClient.registerPhoneNumber` to throw `DuplicateRegistrationException`; assert onboarding status advances to `PHONE_REGISTERED` and no error is returned to caller
    - **Property 9: Duplicate Phone Registration Treated as Success**
    - **Validates: Requirements 5.3**
  - [x]* 14.10 Write property test for onboarding status reflects latest step (Property 10)
    - `OnboardingStateMachineTest`: generate arbitrary valid transition sequences; after each transition assert `OnboardingRecord.status` equals the most recently completed step and the DB write occurred before the method returned
    - **Property 10: Onboarding Status Reflects Most Recent Pipeline Step**
    - **Validates: Requirements 8.2, 8.3**

- [x] 15. Integration tests
  - [x]* 15.1 Full onboarding pipeline integration test
    - Use `@SpringBootTest` + Testcontainers PostgreSQL + WireMock stubs for Graph API and Cloud API
    - Test happy path: POST `/api/v1/onboarding/callback` → assert `OnboardingRecord.status = COMPLETED`, `BusinessToken` row encrypted in DB, all three Meta API stubs called once
    - Test idempotency: submit same request twice with same `Idempotency-Key` → assert second response identical, pipeline called once
    - _Requirements: 4.1–4.5, 5.1–5.3, 6.1–6.2, 18.2_
  - [x]* 15.2 Webhook ingestion end-to-end integration test
    - Testcontainers PostgreSQL; POST valid signed payload → assert `WebhookEvent` persisted with `PROCESSED` status and `FlowEngine` invoked
    - POST unsigned payload → assert 403 and no DB row
    - _Requirements: 9.2–9.4, 10.1–10.5_
  - [x]* 15.3 Flow Engine trigger evaluation integration test
    - Seed DB with active and inactive workflows; send `messages` event; assert only active workflows evaluated and correct actions dispatched to WireMock Cloud API stub
    - _Requirements: 15.1–15.6_
  - [x]* 15.4 RBAC enforcement integration test
    - Generate JWT tokens for ADMIN and BUSINESS_CUSTOMER roles; assert BUSINESS_CUSTOMER cannot access other WABA resources (403); assert ADMIN can access all
    - _Requirements: 19.1–19.6_

- [x] 16. CI/CD pipeline configuration
  - Create `.github/workflows/ci.yml` (or equivalent) with jobs:
    - `build`: `mvn verify` (compiles, runs unit + integration tests)
    - `docker-build`: build Docker image from `Dockerfile`; push to registry on `main` branch
  - Create `Dockerfile`: multi-stage build — `maven:3.9-eclipse-temurin-21` builder stage → `eclipse-temurin:21-jre` runtime stage; expose port 8080
  - Create `docker-compose.yml` for local dev: services `app`, `postgres`, `redis` with env-var placeholders
  - _Requirements: 20.4_

- [x] 17. Final checkpoint — Ensure all tests pass
  - Run `mvn verify` and confirm all unit and integration tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP
- Each task references specific requirements for traceability
- Property tests use jqwik with `@Property(tries = 100)` minimum
- Integration tests use Testcontainers (PostgreSQL) and WireMock for Meta API stubs
- The `TokenEncryptionConverter` must be implemented before any entity that uses `BusinessToken` is tested
- `WabaAuthorizationService.assertAccess` must be called in every controller method that touches WABA-scoped resources
