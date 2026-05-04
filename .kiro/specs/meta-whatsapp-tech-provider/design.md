# Design Document: Meta WhatsApp Tech Provider

## Overview

This document describes the technical design for the Meta WhatsApp Tech Provider platform. The system enables businesses to onboard to WhatsApp Cloud API via Meta's Embedded Signup flow, manages phone number registration and webhook subscriptions, and provides a Flow Builder engine for automated messaging workflows.

The platform acts as a Technology Provider intermediary between business customers and Meta's WhatsApp Business API infrastructure. It is built on Java Spring Boot, backed by PostgreSQL, and integrates with Meta's Graph API and WhatsApp Cloud API.

---

## Architecture

### High-Level Component Map

```mermaid
graph TD
    FE[React Frontend\nMeta JS SDK] -->|HTTPS POST| GW[Spring Boot API Gateway\nAuth + Rate Limiting]
    GW --> ONB[Onboarding Service]
    GW --> FBE[Flow Builder Engine]
    GW --> WH[Webhook Handler]
    ONB --> MIL[Meta Integration Layer\nGraph API + Cloud API]
    FBE --> MIL
    WH --> FE2[Flow Engine]
    FE2 --> MIL
    MIL -->|HTTP| META[(Meta APIs)]
    ONB --> DB[(PostgreSQL)]
    FBE --> DB
    WH --> DB
    FE2 --> DB
    ONB --> CACHE[(Redis Cache)]
    WH --> QUEUE[(RabbitMQ\noptional)]
```

### Request Flow — Embedded Signup

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant FE as React App
    participant SDK as Meta JS SDK
    participant BE as Spring Boot API
    participant META as Meta Graph API

    U->>FE: Click "Login with Facebook"
    FE->>SDK: Launch Embedded Signup dialog
    SDK->>META: OAuth flow
    META-->>SDK: { wabaId, phoneNumberId, code }
    SDK-->>FE: Callback with credentials
    FE->>BE: POST /api/v1/onboarding/callback
    BE->>META: Exchange code → Business Token
    META-->>BE: Business Token
    BE->>META: Register phone number
    BE->>META: Subscribe WABA to webhooks
    BE-->>FE: Onboarding status: COMPLETED
```

### Request Flow — Webhook Event Processing

```mermaid
sequenceDiagram
    participant META as Meta Platform
    participant WH as Webhook Handler
    participant DB as PostgreSQL
    participant FE as Flow Engine
    participant CLOUD as WhatsApp Cloud API

    META->>WH: POST /api/v1/webhooks/meta
    WH->>WH: Validate X-Hub-Signature-256
    WH->>DB: Persist raw event payload
    WH-->>META: HTTP 200 (within 5s)
    WH->>WH: Parse event type
    WH->>FE: Route messages event
    FE->>DB: Load ACTIVE workflows for WABA
    FE->>FE: Evaluate triggers
    FE->>CLOUD: Execute actions (send message)
    FE->>DB: Update event log
```

---

## Components and Interfaces

### 1. React Frontend

Responsibilities:
- Render the Embedded Signup button and invoke the Meta JS SDK
- Capture `{ wabaId, phoneNumberId, code }` from the SDK callback
- Validate all three fields are non-null/non-empty before submission
- POST credentials to `/api/v1/onboarding/callback`
- Display onboarding status and lifecycle events (processing, success, error, abandonment)
- Provide the Flow Builder UI for workflow CRUD

Key interfaces:
- `GET /api/v1/onboarding/init` — fetch Meta App ID and SDK config
- `POST /api/v1/onboarding/callback` — submit signup credentials
- `GET /api/v1/onboarding/{wabaId}/status` — poll onboarding status
- `POST/GET/PUT/PATCH/DELETE /api/v1/workflows` — workflow management

### 2. API Gateway (Spring Boot)

Responsibilities:
- JWT authentication and RBAC enforcement via Spring Security
- Request routing to downstream services
- Rate limiting
- Idempotency-Key header processing and deduplication
- Consistent HTTP status code enforcement

Key Spring Security configuration:
- Public endpoints: `GET /api/v1/webhooks/meta` (verification), `GET /actuator/health`
- All other endpoints require valid JWT
- Role-based method security: `@PreAuthorize("hasRole('ADMIN')")`

### 3. Onboarding Service

Responsibilities:
- Orchestrate the full onboarding pipeline: token exchange → phone registration → webhook subscription
- Enforce the 30-second token exchange window
- Manage `OnboardingRecord` state machine transitions
- Emit `OnboardingEventLog` entries at each transition
- Handle idempotency for duplicate onboarding requests

State machine:

```
INITIATED → TOKEN_EXCHANGED → PHONE_REGISTERED → WEBHOOK_SUBSCRIBED → COMPLETED
                ↓                    ↓                    ↓
        TOKEN_EXCHANGE_FAILED  PHONE_REGISTRATION_FAILED  WEBHOOK_SUBSCRIPTION_FAILED
```

### 4. Flow Builder Engine

Responsibilities:
- CRUD operations for `Workflow` entities
- Validate trigger types (`KEYWORD_MATCH`, `MESSAGE_RECEIVED`, `ACCOUNT_STATUS_CHANGE`)
- Validate action types (`SEND_TEXT_MESSAGE`, `SEND_TEMPLATE_MESSAGE`, `WEBHOOK_FORWARD`)
- Enforce WABA-scoped workflow isolation

### 5. Webhook Handler

Responsibilities:
- Expose `POST /api/v1/webhooks/meta` for incoming Meta events
- Expose `GET /api/v1/webhooks/meta` for Meta's verification challenge
- Validate `X-Hub-Signature-256` HMAC on every request
- Persist raw payload to `WebhookEvent` before any processing
- Return HTTP 200 within 5 seconds
- Parse and route events to Flow Engine or logging subsystem

### 6. Flow Engine

Responsibilities:
- Receive routed `messages` events from Webhook Handler
- Load all `ACTIVE` workflows for the event's recipient WABA ID
- Evaluate trigger conditions (case-insensitive keyword match for `KEYWORD_MATCH`)
- Execute matched workflow actions in stored order
- Retry failed Cloud API calls up to 3 times with exponential backoff
- Log evaluation results (workflow ID, trigger type, event ID, outcome)

### 7. Meta Integration Layer

Responsibilities:
- Encapsulate all outbound Meta Graph API and WhatsApp Cloud API calls
- Enforce API versioning (configurable `GRAPH_API_VERSION` env var)
- Log every outbound call: endpoint, HTTP status, latency ms
- Implement retry logic with exponential backoff
- Surface typed exceptions: `TokenExpiredException`, `MetaApiException`, `DuplicateRegistrationException`

Interface:

```java
public interface MetaApiClient {
    BusinessToken exchangeToken(String code, String wabaId);
    void registerPhoneNumber(String phoneNumberId, String accessToken);
    void subscribeWebhook(String wabaId, String accessToken, String webhookUrl, String verifyToken);
    MessageResponse sendTextMessage(String phoneNumberId, String to, String text, String accessToken);
    MessageResponse sendTemplateMessage(String phoneNumberId, String to, TemplateConfig template, String accessToken);
}
```

---

## Data Models

### Customer

```sql
CREATE TABLE customer (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_name VARCHAR(255) NOT NULL,
    waba_id       VARCHAR(100) UNIQUE NOT NULL,
    phone_number_id VARCHAR(100),
    status        VARCHAR(20) NOT NULL CHECK (status IN ('PENDING','ACTIVE','FAILED')),
    created_at    TIMESTAMP NOT NULL DEFAULT now(),
    updated_at    TIMESTAMP NOT NULL DEFAULT now()
);
```

### BusinessToken

```sql
CREATE TABLE business_token (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id   UUID NOT NULL REFERENCES customer(id),
    access_token  TEXT NOT NULL,  -- AES-256 encrypted at application layer
    token_type    VARCHAR(50) NOT NULL DEFAULT 'Bearer',
    expires_at    TIMESTAMP,
    created_at    TIMESTAMP NOT NULL DEFAULT now()
);
```

Token encryption: AES-256-GCM via Spring's `@Convert` JPA attribute converter. The encryption key is injected from environment variable `TOKEN_ENCRYPTION_KEY`. The plaintext token is never written to logs or returned in API responses.

### OnboardingRecord

```sql
CREATE TABLE onboarding_record (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id      UUID NOT NULL REFERENCES customer(id),
    waba_id          VARCHAR(100) NOT NULL,
    status           VARCHAR(50) NOT NULL,
    error_detail     TEXT,
    retry_count      INT NOT NULL DEFAULT 0,
    idempotency_key  VARCHAR(255),
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    updated_at       TIMESTAMP NOT NULL DEFAULT now()
);
```

Valid status values: `INITIATED`, `TOKEN_EXCHANGED`, `PHONE_REGISTERED`, `WEBHOOK_SUBSCRIBED`, `COMPLETED`, `PHONE_REGISTRATION_FAILED`, `WEBHOOK_SUBSCRIPTION_FAILED`, `TOKEN_EXCHANGE_FAILED`.

### Workflow

```sql
CREATE TABLE workflow (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id    UUID NOT NULL REFERENCES customer(id),
    waba_id        VARCHAR(100) NOT NULL,
    name           VARCHAR(255) NOT NULL,
    trigger_type   VARCHAR(50) NOT NULL CHECK (trigger_type IN ('KEYWORD_MATCH','MESSAGE_RECEIVED','ACCOUNT_STATUS_CHANGE')),
    trigger_config JSONB NOT NULL,
    actions        JSONB NOT NULL,
    is_active      BOOLEAN NOT NULL DEFAULT true,
    created_at     TIMESTAMP NOT NULL DEFAULT now(),
    updated_at     TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_workflow_waba_active ON workflow(waba_id, is_active);
```

Example `trigger_config` for `KEYWORD_MATCH`:
```json
{ "keyword": "HELP" }
```

Example `actions` array:
```json
[
  { "type": "SEND_TEXT_MESSAGE", "text": "Hello! How can we help?" },
  { "type": "SEND_TEMPLATE_MESSAGE", "templateName": "welcome_v2", "languageCode": "en_US" }
]
```

### WebhookEvent

```sql
CREATE TABLE webhook_event (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id         UUID REFERENCES customer(id),
    event_type          VARCHAR(100),
    waba_id             VARCHAR(100) NOT NULL,
    phone_number_id     VARCHAR(100),
    payload             JSONB NOT NULL,
    processing_status   VARCHAR(20) NOT NULL CHECK (processing_status IN ('RECEIVED','PROCESSED','FAILED','PARSE_FAILED')),
    routing_destination VARCHAR(100),
    processed_at        TIMESTAMP,
    created_at          TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_webhook_event_waba ON webhook_event(waba_id, created_at);
```

Retention: 90 days minimum. A scheduled job purges records older than 90 days.

### OnboardingEventLog

```sql
CREATE TABLE onboarding_event_log (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    waba_id      VARCHAR(100) NOT NULL,
    event_type   VARCHAR(100) NOT NULL,
    outcome      VARCHAR(20) NOT NULL CHECK (outcome IN ('SUCCESS','FAILURE')),
    error_detail TEXT,
    created_at   TIMESTAMP NOT NULL DEFAULT now()
);

CREATE INDEX idx_onboarding_log_waba ON onboarding_event_log(waba_id, created_at);
```

Retention: 1 year minimum.

### IdempotencyRecord

```sql
CREATE TABLE idempotency_record (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key  VARCHAR(255) UNIQUE NOT NULL,
    response_body    TEXT NOT NULL,
    created_at       TIMESTAMP NOT NULL DEFAULT now(),
    expires_at       TIMESTAMP NOT NULL
);

CREATE INDEX idx_idempotency_key ON idempotency_record(idempotency_key);
```

TTL: 24 hours. A scheduled job or PostgreSQL `pg_cron` purges expired records.

---

## API Contracts

### Onboarding APIs

#### GET /api/v1/onboarding/init
Returns Meta SDK configuration for the frontend.

Response `200 OK`:
```json
{
  "appId": "string",
  "configId": "string",
  "permissionScopes": ["whatsapp_business_management", "whatsapp_business_messaging"]
}
```

#### POST /api/v1/onboarding/callback
Initiates the full onboarding pipeline.

Request headers: `Authorization: Bearer <jwt>`, `Idempotency-Key: <uuid>`

Request body:
```json
{
  "wabaId": "string",
  "phoneNumberId": "string",
  "code": "string"
}
```

Response `201 Created`:
```json
{
  "onboardingId": "uuid",
  "wabaId": "string",
  "status": "INITIATED"
}
```

Error responses: `400` (missing fields), `409` (already onboarded), `422` (expired code), `502` (Meta API failure).

#### GET /api/v1/onboarding/{wabaId}/status

Response `200 OK` (Business_Customer role):
```json
{
  "wabaId": "string",
  "status": "COMPLETED",
  "updatedAt": "2024-01-01T12:00:00Z"
}
```

Response `200 OK` (Admin role — includes diagnostics):
```json
{
  "wabaId": "string",
  "status": "PHONE_REGISTRATION_FAILED",
  "updatedAt": "2024-01-01T12:00:00Z",
  "errorDetail": "string",
  "retryCount": 2
}
```

#### GET /api/v1/onboarding/{wabaId}/events
Admin only. Returns paginated onboarding event history.

Response `200 OK`:
```json
{
  "events": [
    {
      "eventType": "TOKEN_EXCHANGE_SUCCEEDED",
      "outcome": "SUCCESS",
      "errorDetail": null,
      "createdAt": "2024-01-01T12:00:00Z"
    }
  ],
  "page": 0,
  "size": 20,
  "total": 11
}
```

### Webhook APIs

#### GET /api/v1/webhooks/meta
Meta verification challenge. No authentication required.

Query params: `hub.mode`, `hub.verify_token`, `hub.challenge`

Response `200 OK`: returns `hub.challenge` value as plain text when `hub.verify_token` matches configured token.
Response `403 Forbidden`: when token does not match.

#### POST /api/v1/webhooks/meta
Receives incoming Meta webhook events. No JWT required; authenticated via `X-Hub-Signature-256`.

Response `200 OK`: always returned within 5 seconds after persisting payload.

#### GET /api/v1/webhooks/events
Admin only. Query params: `wabaId`, `eventType`, `status`, `from`, `to`, `page`, `size`.

### Flow Builder APIs

#### POST /api/v1/workflows

Request body:
```json
{
  "wabaId": "string",
  "name": "string",
  "triggerType": "KEYWORD_MATCH",
  "triggerConfig": { "keyword": "HELP" },
  "actions": [
    { "type": "SEND_TEXT_MESSAGE", "text": "How can we help?" }
  ]
}
```

Response `201 Created`:
```json
{
  "id": "uuid",
  "wabaId": "string",
  "name": "string",
  "triggerType": "KEYWORD_MATCH",
  "triggerConfig": { "keyword": "HELP" },
  "actions": [...],
  "isActive": true,
  "createdAt": "2024-01-01T12:00:00Z",
  "updatedAt": "2024-01-01T12:00:00Z"
}
```

Error: `400` with validation message for unsupported trigger/action types.

#### GET /api/v1/workflows
Query params: `wabaId`, `status`, `page`, `size`.

#### GET /api/v1/workflows/{id}
Response `200 OK` with full workflow definition. `404` if not found.

#### PUT /api/v1/workflows/{id}
Full replacement. Same validation as creation. `404` if not found.

#### PATCH /api/v1/workflows/{id}/status
Request body: `{ "isActive": true | false }`

#### DELETE /api/v1/workflows/{id}
Response `204 No Content`. `404` if not found.

---

## Security Design

### Authentication
- All endpoints except `GET /api/v1/webhooks/meta` and `GET /actuator/health` require a valid JWT
- JWT validated by Spring Security using a configured signing key (env var `JWT_SECRET`)
- Token expiry enforced; expired tokens return `401`

### Authorization (RBAC)
- Two roles: `ADMIN` and `BUSINESS_CUSTOMER`
- `BUSINESS_CUSTOMER` users are bound to a single `wabaId` stored in their JWT claims
- Spring Security `@PreAuthorize` annotations enforce role checks at the controller layer
- Resource-level WABA isolation: a `WabaAuthorizationService` checks that the requesting user's WABA ID matches the resource's WABA ID before any data access
- Cross-WABA access returns `403`; all authorization failures are logged with user ID, resource, and timestamp

### Webhook Signature Validation
- Every `POST /api/v1/webhooks/meta` request must include `X-Hub-Signature-256: sha256=<hmac>`
- HMAC computed using `APP_SECRET` env var and raw request body
- Requests with missing or invalid signatures are rejected with `403` before any processing

### Token Encryption
- `BusinessToken.access_token` encrypted with AES-256-GCM at the JPA layer via a custom `AttributeConverter`
- Encryption key sourced from `TOKEN_ENCRYPTION_KEY` env var (minimum 256-bit key)
- Plaintext token is never written to logs, never returned in API responses
- Log statements that reference token objects use a `TokenMask` wrapper that renders as `[REDACTED]`

### Transport Security
- HTTPS enforced on all endpoints via Spring Boot SSL configuration
- HTTP requests redirected to HTTPS in production profile

### Idempotency
- `Idempotency-Key` header processed by an `IdempotencyFilter` before the controller
- On first request: execute and store `{ key, responseBody, expiresAt }` in `idempotency_record`
- On duplicate request within 24 hours: return stored response without re-executing
- Keys expire after 24 hours; expired keys allow re-execution

---

## Retry and Resilience Strategy

| Operation | Max Retries | Backoff Strategy | Failure Outcome |
|---|---|---|---|
| Token exchange (Meta Graph API) | 3 | Exponential (1s, 2s, 4s) | HTTP 502; status → TOKEN_EXCHANGE_FAILED |
| Phone registration (Cloud API) | 3 | Exponential (1s, 2s, 4s) | Status → PHONE_REGISTRATION_FAILED; Admin notified |
| Webhook subscription (Graph API) | 3 | Exponential (1s, 2s, 4s) | Status → WEBHOOK_SUBSCRIPTION_FAILED; Admin notified |
| Flow Engine action execution | 3 | Exponential (1s, 2s, 4s) | Log failure with workflow ID, action type, error |

Additional resilience rules:
- Token exchange must be initiated within 5 seconds of `Token_Code` receipt
- Token exchange must complete within 30 seconds of `Token_Code` issuance
- Duplicate phone registration responses (`already_registered` error code) are treated as success — no retry, no error returned to caller
- Webhook handler always returns HTTP 200 to Meta after persisting payload, even if downstream processing fails, to prevent Meta retries

---

## Error Handling

### HTTP Status Code Contract

| Code | Meaning | Example |
|---|---|---|
| 200 | Success | GET requests, webhook acknowledgement |
| 201 | Resource created | POST /api/v1/workflows |
| 204 | No content | DELETE /api/v1/workflows/{id} |
| 400 | Validation error | Unsupported trigger type |
| 401 | Unauthenticated | Missing or expired JWT |
| 403 | Unauthorized | Cross-WABA access, invalid webhook signature |
| 404 | Not found | Workflow ID does not exist |
| 409 | Conflict | WABA already onboarded |
| 422 | Unprocessable entity | Expired Token_Code |
| 502 | Upstream failure | Meta API error after retries exhausted |

### Global Exception Handler
A `@ControllerAdvice` maps domain exceptions to HTTP responses:
- `TokenExpiredException` → 422
- `MetaApiException` → 502
- `ResourceNotFoundException` → 404
- `DuplicateOnboardingException` → 409
- `AccessDeniedException` → 403
- `ConstraintViolationException` → 400

### Startup Validation
On application startup, a `RequiredEnvValidator` bean checks for all required environment variables and throws `IllegalStateException` with a descriptive message if any are missing, causing fail-fast before the application accepts traffic.

Required variables: `DATABASE_URL`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `META_APP_ID`, `META_APP_SECRET`, `TOKEN_ENCRYPTION_KEY`, `JWT_SECRET`, `WEBHOOK_VERIFY_TOKEN`, `GRAPH_API_VERSION`.

---

## Monitoring and Observability

- `GET /actuator/health` — reports application status, database connectivity, and Meta API reachability
- `GET /actuator/metrics` — JVM metrics, HTTP request counts, error rates via Micrometer
- All outbound Meta API calls logged at INFO level: `[META_API] endpoint={} status={} latencyMs={}`
- Token exchange failure rate monitored via a `MeterRegistry` counter; a scheduled task checks the rate every 5 minutes and emits a WARNING log if > 10% failure rate
- Uptime tracked via a rolling 7-day window; drops below 99% emit an ALERT log
- Webhook event log retention: 90 days (scheduled purge job)
- Onboarding event log retention: 1 year (scheduled purge job)

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Business Token Never Appears in Plaintext

*For any* Business_Token stored or returned by the system, scanning the application logs, API response bodies, and database `access_token` column must never reveal the plaintext token value.

**Validates: Requirements 4.3, 4.6, 7.1**

---

### Property 2: Idempotency — Repeated Requests Return Identical Responses

*For any* onboarding API request that includes an `Idempotency-Key` header, submitting the same request a second time within 24 hours must return a response body identical to the first response, without re-executing the onboarding pipeline.

**Validates: Requirements 7.6, 18.2**

---

### Property 3: Webhook Signature Rejection

*For any* incoming POST to `/api/v1/webhooks/meta` where the `X-Hub-Signature-256` header is absent, malformed, or computed from a different secret, the system must return HTTP 403 and must not persist or process the payload.

**Validates: Requirements 9.3**

---

### Property 4: Webhook Event Routing Correctness

*For any* valid webhook payload, if the parsed event type is `messages` then the routing destination must be `FLOW_ENGINE`; if the parsed event type is `message_status` or `account_update` then the routing destination must be `LOGGING`.

**Validates: Requirements 10.3, 10.4**

---

### Property 5: Workflow Validation Invariant

*For any* workflow creation or update request, if the `triggerType` is not one of `{KEYWORD_MATCH, MESSAGE_RECEIVED, ACCOUNT_STATUS_CHANGE}` or any action `type` is not one of `{SEND_TEXT_MESSAGE, SEND_TEMPLATE_MESSAGE, WEBHOOK_FORWARD}`, the system must return HTTP 400 and must not persist the workflow.

**Validates: Requirements 12.2, 12.3, 14.2**

---

### Property 6: INACTIVE Workflows Are Never Evaluated

*For any* incoming `messages` event processed by the Flow Engine, the set of workflows evaluated must contain only workflows where `is_active = true` and `waba_id` matches the event's recipient WABA ID. No `INACTIVE` workflow must ever be triggered.

**Validates: Requirements 14.5, 15.1**

---

### Property 7: KEYWORD_MATCH Is Case-Insensitive

*For any* `KEYWORD_MATCH` workflow with keyword `K` and any inbound message body `M`, the trigger must fire if and only if `lowercase(K) == lowercase(trim(M))`. The match result must be identical regardless of the case of `K` or `M`.

**Validates: Requirements 15.2**

---

### Property 8: RBAC — Business_Customer Cannot Access Other WABA Resources

*For any* authenticated request from a user with role `BUSINESS_CUSTOMER` whose JWT contains `wabaId = W`, any attempt to read or modify a resource associated with a different `wabaId W' ≠ W` must return HTTP 403 and must not return or modify any data.

**Validates: Requirements 7.3, 19.3, 19.5, 8.6**

---

### Property 9: Duplicate Phone Registration Treated as Success

*For any* phone registration request where the Meta Cloud API returns an error code indicating the phone number is already registered, the system must return a success response to the caller and must advance the onboarding status to `PHONE_REGISTERED` without surfacing an error.

**Validates: Requirements 5.3**

---

### Property 10: Onboarding Status Reflects Most Recent Pipeline Step

*For any* onboarding record, the `status` field must always equal the most recently completed (or failed) pipeline step. After each state transition, the status must be updated atomically before the response is returned to the caller.

**Validates: Requirements 8.2, 8.3**

---

## Testing Strategy

### Dual Testing Approach

Unit tests and property-based tests are complementary:
- Unit tests cover specific examples, integration points, and error conditions
- Property-based tests verify universal invariants across a wide input space

### Property-Based Testing

The project uses **jqwik** (Java property-based testing library) for all property tests.

Each property test is configured to run a minimum of 100 tries (`@Property(tries = 100)`).

Each test is tagged with a comment referencing the design property:
```java
// Feature: meta-whatsapp-tech-provider, Property 7: KEYWORD_MATCH Is Case-Insensitive
@Property(tries = 100)
void keywordMatchIsCaseInsensitive(@ForAll String keyword, @ForAll String messageBody) { ... }
```

Properties to implement as jqwik tests:

| Property | Test Class | Key Generators |
|---|---|---|
| P1: Token never plaintext | `BusinessTokenSecurityTest` | Arbitrary token strings, log capture |
| P2: Idempotency | `IdempotencyServiceTest` | Arbitrary request payloads, UUID keys |
| P3: Webhook signature rejection | `WebhookHandlerTest` | Arbitrary payloads, tampered signatures |
| P4: Webhook routing correctness | `WebhookRouterTest` | Arbitrary payloads with valid event types |
| P5: Workflow validation invariant | `WorkflowValidationTest` | Arbitrary trigger/action type strings |
| P6: INACTIVE workflows not evaluated | `FlowEngineTest` | Mixed active/inactive workflow sets |
| P7: KEYWORD_MATCH case-insensitive | `TriggerEvaluatorTest` | Arbitrary keyword and message strings |
| P8: RBAC isolation | `RbacAuthorizationTest` | Arbitrary WABA IDs, user roles |
| P9: Duplicate registration as success | `PhoneRegistrationServiceTest` | Simulated already-registered responses |
| P10: Status reflects latest step | `OnboardingStateMachineTest` | Arbitrary transition sequences |

### Unit Tests

Focus areas:
- `OnboardingService`: token exchange timeout enforcement, retry logic, state transitions
- `MetaApiClient`: HTTP error mapping, retry with exponential backoff
- `WebhookHandler`: signature validation, payload persistence, 200 response timing
- `FlowEngine`: action execution order, retry on Cloud API failure
- `IdempotencyFilter`: key lookup, response caching, TTL expiry
- `RequiredEnvValidator`: fail-fast on missing variables
- All REST controllers: request validation, response shape, HTTP status codes

### Integration Tests

- Full onboarding pipeline with WireMock stubs for Meta Graph API and Cloud API
- Webhook event ingestion end-to-end with a real PostgreSQL test container (Testcontainers)
- Flow Engine trigger evaluation with database-backed workflows
- RBAC enforcement across all protected endpoints

### Test Configuration

- Spring Boot test profiles: `test` profile with H2 or Testcontainers PostgreSQL
- WireMock for Meta API stubs
- Testcontainers for PostgreSQL and Redis in integration tests
- CI pipeline runs unit tests + integration tests on every pull request
