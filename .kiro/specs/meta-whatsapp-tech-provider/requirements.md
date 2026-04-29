# Requirements Document

## Introduction

This document defines the requirements for a Meta WhatsApp Tech Provider platform built on Spring Boot. The system enables businesses to onboard to WhatsApp Cloud API via Meta's Embedded Signup flow, manage phone number registration, subscribe to webhooks, and automate messaging workflows through a Flow Builder engine. The platform acts as a Technology Provider (Tech Provider) intermediary between business customers and Meta's WhatsApp Business API infrastructure.

---

## Glossary

- **System**: The Meta WhatsApp Tech Provider Spring Boot application
- **Embedded_Signup**: Meta's JavaScript SDK-based OAuth flow that allows businesses to connect their WhatsApp Business Account to the platform
- **WABA**: WhatsApp Business Account — the Meta business entity associated with a customer
- **Phone_Number_ID**: Meta's identifier for a registered WhatsApp-enabled phone number
- **Token_Code**: A short-lived authorization code (valid for 30 seconds) returned by the Embedded Signup flow, used to obtain a business access token
- **Business_Token**: A long-lived access token obtained by exchanging a Token_Code, used to authenticate Graph API and WhatsApp Cloud API calls
- **Graph_API**: Meta's REST API for managing business accounts, tokens, and WABA configuration
- **WhatsApp_Cloud_API**: Meta's hosted API for sending and receiving WhatsApp messages
- **Webhook**: An HTTP callback endpoint that Meta calls to deliver real-time events (messages, status updates) to the System
- **Flow_Builder**: The System's workflow automation engine that allows admins to define trigger-action pairs for automated messaging responses
- **Workflow**: A stored automation rule consisting of a trigger condition and one or more actions
- **Trigger**: An event condition (e.g., incoming message keyword match) that initiates a Workflow
- **Action**: An operation executed by the Flow_Builder when a Trigger fires (e.g., send a reply message)
- **Onboarding**: The end-to-end process of connecting a business customer's WABA to the System, including token exchange, phone registration, and webhook subscription
- **Admin**: A platform operator with full access to manage customers, workflows, and system configuration
- **Business_Customer**: A business entity that has completed or is undergoing Onboarding
- **Flow_Engine**: The runtime component that evaluates incoming Webhook events against stored Workflows and executes matching Actions
- **Idempotency_Key**: A client-supplied identifier used to prevent duplicate processing of repeated API requests
- **RBAC**: Role-Based Access Control — the authorization model restricting system features by user role (Admin, Business_Customer)

---

## Requirements

### Requirement 1: Embedded Signup Button

**User Story:** As a Business_Customer, I want to initiate the WhatsApp Business Account connection process via a signup button, so that I can link my WABA to the platform without manual API configuration.

#### Acceptance Criteria

1. THE System SHALL render an Embedded Signup button on the onboarding page that invokes the Meta JavaScript SDK when clicked.
2. WHEN the Embedded Signup button is clicked, THE System SHALL launch the Meta Embedded Signup OAuth dialog using the configured Meta App ID and required permission scopes.
3. WHILE the Embedded Signup dialog is active, THE System SHALL maintain the user session and prevent duplicate dialog launches.
4. IF the Meta JavaScript SDK fails to load, THEN THE System SHALL display an error message instructing the user to refresh and retry.

---

### Requirement 2: Capture Signup Response

**User Story:** As a Business_Customer, I want the platform to automatically capture my WABA ID, Phone Number ID, and authorization code after completing signup, so that I do not need to manually enter these credentials.

#### Acceptance Criteria

1. WHEN the Embedded Signup flow completes successfully, THE System SHALL capture the WABA ID, Phone_Number_ID, and Token_Code from the Meta SDK callback response.
2. WHEN the signup response is captured, THE System SHALL transmit the WABA ID, Phone_Number_ID, and Token_Code to the backend onboarding API endpoint via an authenticated HTTPS POST request.
3. THE System SHALL validate that the captured WABA ID, Phone_Number_ID, and Token_Code are all non-null and non-empty before submitting to the backend.
4. IF any of the required fields (WABA ID, Phone_Number_ID, Token_Code) are absent from the SDK callback, THEN THE System SHALL log the incomplete response and display an error message to the user.

---

### Requirement 3: Handle Signup Lifecycle Events

**User Story:** As a Business_Customer, I want the platform to handle all outcomes of the signup flow gracefully, so that I receive clear feedback whether signup succeeded, was abandoned, or encountered an error.

#### Acceptance Criteria

1. WHEN the Embedded Signup flow is completed successfully, THE System SHALL transition the onboarding UI to a "Processing" state and initiate the backend onboarding sequence.
2. WHEN the user closes or cancels the Embedded Signup dialog without completing it, THE System SHALL record the abandonment event and display a prompt allowing the user to restart the signup flow.
3. IF the Meta SDK returns an error code during the signup flow, THEN THE System SHALL log the error code and display a user-facing message describing the failure and next steps.
4. THE System SHALL store the signup lifecycle event (success, abandonment, or error) with a timestamp in the database for audit purposes.

---

### Requirement 4: Token Exchange

**User Story:** As a platform operator, I want the system to exchange the short-lived Token_Code for a Business_Token immediately after signup, so that the token is obtained before the 30-second expiry window closes.

#### Acceptance Criteria

1. WHEN the backend receives a Token_Code, THE System SHALL initiate a token exchange request to the Meta Graph API within 5 seconds of receipt.
2. THE System SHALL complete the token exchange with the Meta Graph API within 30 seconds of the Token_Code being issued.
3. WHEN the token exchange succeeds, THE System SHALL store the resulting Business_Token in encrypted form in the database, associated with the corresponding WABA ID and Business_Customer record.
4. IF the token exchange request to the Meta Graph API fails due to an expired Token_Code, THEN THE System SHALL return an error response with HTTP status 422 and a message indicating the token has expired, and SHALL prompt the user to restart the Embedded Signup flow.
5. IF the token exchange request fails due to a Meta Graph API error (non-expiry), THEN THE System SHALL retry the request up to 3 times with exponential backoff before returning an HTTP 502 error response.
6. THE System SHALL never log or expose the Business_Token in plaintext in application logs or API responses.

---

### Requirement 5: Phone Number Registration

**User Story:** As a Business_Customer, I want my WhatsApp phone number to be registered with the WhatsApp Cloud API automatically after token exchange, so that I can send and receive messages without manual configuration.

#### Acceptance Criteria

1. WHEN the Business_Token is successfully obtained, THE System SHALL submit a phone number registration request to the WhatsApp Cloud API using the captured Phone_Number_ID.
2. WHEN phone number registration succeeds, THE System SHALL update the Business_Customer record to reflect the registered Phone_Number_ID and set the onboarding status to "PHONE_REGISTERED".
3. IF the phone number registration request returns an error indicating the phone number is already registered, THEN THE System SHALL treat the registration as successful and proceed to the next onboarding step without returning an error to the caller.
4. IF the phone number registration request fails for any reason other than duplicate registration, THEN THE System SHALL retry up to 3 times with exponential backoff and, upon exhausting retries, set the onboarding status to "PHONE_REGISTRATION_FAILED" and notify the Admin.
5. THE System SHALL record the timestamp of successful phone number registration in the Business_Customer record.

---

### Requirement 6: Webhook Subscription

**User Story:** As a platform operator, I want the system to subscribe to Meta webhooks for each customer's WABA automatically, so that the platform receives real-time message and status events without manual configuration.

#### Acceptance Criteria

1. WHEN phone number registration is confirmed, THE System SHALL submit a webhook subscription request to the Meta Graph API for the customer's WABA ID, specifying the platform's webhook URL and verification token.
2. WHEN the webhook subscription succeeds, THE System SHALL update the Business_Customer record to set the onboarding status to "WEBHOOK_SUBSCRIBED".
3. IF the webhook subscription request fails, THEN THE System SHALL retry up to 3 times with exponential backoff and, upon exhausting retries, set the onboarding status to "WEBHOOK_SUBSCRIPTION_FAILED" and notify the Admin.
4. THE System SHALL store the webhook subscription confirmation details (subscription ID, subscribed fields) in the database associated with the Business_Customer record.
5. THE System SHALL support re-subscription for an existing WABA without creating duplicate subscriptions.

---

### Requirement 7: Secure Onboarding Data Storage

**User Story:** As a platform operator, I want all sensitive onboarding data to be stored securely, so that Business_Customer credentials and tokens are protected from unauthorized access.

#### Acceptance Criteria

1. THE System SHALL store all Business_Tokens using AES-256 encryption at rest in the PostgreSQL database.
2. THE System SHALL enforce HTTPS for all API endpoints that transmit or receive tokens, WABA IDs, or Phone_Number_IDs.
3. THE System SHALL apply RBAC such that only users with the Admin role can read stored Business_Token records.
4. THE System SHALL associate each stored token and onboarding record with a specific Business_Customer entity using a foreign key relationship.
5. THE System SHALL record the creation timestamp, last-updated timestamp, and the user or process that last modified each onboarding record.
6. IF a duplicate onboarding request is received for an existing WABA ID (identified by Idempotency_Key or WABA ID), THEN THE System SHALL return the existing onboarding record without re-executing the onboarding sequence.

---

### Requirement 8: Onboarding Status Visibility

**User Story:** As an Admin or Business_Customer, I want to view the current onboarding status for any business account, so that I can identify and resolve issues in the onboarding pipeline.

#### Acceptance Criteria

1. THE System SHALL expose a REST API endpoint `GET /api/v1/onboarding/{wabaId}/status` that returns the current onboarding status for the specified WABA ID.
2. THE System SHALL return onboarding status values from the set: `INITIATED`, `TOKEN_EXCHANGED`, `PHONE_REGISTERED`, `WEBHOOK_SUBSCRIBED`, `COMPLETED`, `PHONE_REGISTRATION_FAILED`, `WEBHOOK_SUBSCRIPTION_FAILED`, `TOKEN_EXCHANGE_FAILED`.
3. WHEN the onboarding sequence completes all steps successfully, THE System SHALL set the onboarding status to `COMPLETED`.
4. THE System SHALL include the timestamp of the last status change in the onboarding status API response.
5. WHERE the requesting user has the Admin role, THE System SHALL include additional diagnostic fields (error details, retry counts) in the onboarding status response.
6. WHERE the requesting user has the Business_Customer role, THE System SHALL return only the status value and last-updated timestamp, excluding internal diagnostic fields.

---

### Requirement 9: Webhook Event Reception

**User Story:** As a platform operator, I want the system to receive and acknowledge Meta webhook events reliably, so that no incoming messages or status updates are lost.

#### Acceptance Criteria

1. THE System SHALL expose a publicly accessible HTTPS endpoint `POST /api/v1/webhooks/meta` to receive incoming webhook events from Meta.
2. WHEN a webhook event is received, THE System SHALL respond with HTTP 200 within 5 seconds to acknowledge receipt.
3. THE System SHALL validate the `X-Hub-Signature-256` header on every incoming webhook request and reject requests with invalid signatures with HTTP 403.
4. WHEN a webhook event passes signature validation, THE System SHALL persist the raw event payload to the database before processing.
5. THE System SHALL expose a `GET /api/v1/webhooks/meta` endpoint that responds to Meta's webhook verification challenge by returning the `hub.challenge` value when the `hub.verify_token` matches the configured verification token.
6. IF the webhook event payload cannot be parsed into a known event type, THEN THE System SHALL log the raw payload with a WARNING level log entry and return HTTP 200 to prevent Meta from retrying.

---

### Requirement 10: Webhook Event Parsing and Routing

**User Story:** As a platform operator, I want incoming webhook events to be parsed and routed to the appropriate processing component, so that each event type is handled correctly.

#### Acceptance Criteria

1. WHEN a webhook event is persisted, THE System SHALL parse the event payload to extract the event type, sender ID, recipient Phone_Number_ID, and message content.
2. THE System SHALL support parsing of the following Meta webhook event types: `messages` (inbound message), `message_status` (delivery/read receipts), and `account_update` (WABA status changes).
3. WHEN a parsed event is of type `messages`, THE System SHALL route the event to the Flow_Engine for Workflow evaluation.
4. WHEN a parsed event is of type `message_status` or `account_update`, THE System SHALL route the event to the logging and monitoring subsystem.
5. THE System SHALL update the persisted webhook event record with the parsed event type and routing destination after successful parsing.
6. IF parsing fails for a known event type, THEN THE System SHALL set the webhook event record status to `PARSE_FAILED` and emit an error log entry.

---

### Requirement 11: Webhook Event Logging

**User Story:** As an Admin, I want all webhook events to be logged with sufficient detail, so that I can audit message traffic and diagnose delivery issues.

#### Acceptance Criteria

1. THE System SHALL log every received webhook event with the following fields: event ID, event type, WABA ID, Phone_Number_ID, receipt timestamp, processing status, and routing destination.
2. WHEN a webhook event is successfully processed by the Flow_Engine, THE System SHALL update the event log record with a `PROCESSED` status and the processing completion timestamp.
3. IF a webhook event fails processing, THEN THE System SHALL update the event log record with a `FAILED` status and the error message.
4. THE System SHALL retain webhook event log records for a minimum of 90 days.
5. THE System SHALL expose a REST API endpoint `GET /api/v1/webhooks/events` that allows Admins to query webhook event logs filtered by WABA ID, event type, status, and date range.

---

### Requirement 12: Flow Builder — Workflow Creation

**User Story:** As an Admin, I want to create automated messaging workflows in the Flow Builder, so that the platform can respond to incoming WhatsApp messages automatically.

#### Acceptance Criteria

1. THE System SHALL expose a REST API endpoint `POST /api/v1/workflows` that accepts a Workflow definition containing a name, a Trigger configuration, and one or more Action configurations.
2. WHEN a Workflow is created, THE System SHALL validate that the Trigger type is one of the supported types: `KEYWORD_MATCH`, `MESSAGE_RECEIVED`, `ACCOUNT_STATUS_CHANGE`.
3. WHEN a Workflow is created, THE System SHALL validate that each Action type is one of the supported types: `SEND_TEXT_MESSAGE`, `SEND_TEMPLATE_MESSAGE`, `WEBHOOK_FORWARD`.
4. WHEN a valid Workflow creation request is received, THE System SHALL persist the Workflow to the database with a system-generated UUID, creation timestamp, and initial status of `ACTIVE`.
5. IF a Workflow creation request contains an unsupported Trigger type or Action type, THEN THE System SHALL return HTTP 400 with a descriptive validation error message.
6. THE System SHALL associate each Workflow with a specific WABA ID so that the Flow_Engine evaluates only Workflows belonging to the event's recipient WABA.

---

### Requirement 13: Flow Builder — Workflow Persistence and Retrieval

**User Story:** As an Admin, I want to save and retrieve workflows, so that automation rules persist across system restarts and can be reviewed at any time.

#### Acceptance Criteria

1. THE System SHALL persist all Workflow definitions in the PostgreSQL database using JPA/Hibernate entities.
2. THE System SHALL expose a REST API endpoint `GET /api/v1/workflows/{workflowId}` that returns the full Workflow definition for the specified workflow ID.
3. THE System SHALL expose a REST API endpoint `GET /api/v1/workflows` that returns a paginated list of all Workflows, filterable by WABA ID and status.
4. WHEN a Workflow is retrieved, THE System SHALL include the Workflow ID, name, Trigger configuration, Action configurations, status, creation timestamp, and last-updated timestamp in the response.
5. THE System SHALL return HTTP 404 if a requested Workflow ID does not exist in the database.

---

### Requirement 14: Flow Builder — Workflow Editing

**User Story:** As an Admin, I want to edit existing workflows, so that I can update automation rules without deleting and recreating them.

#### Acceptance Criteria

1. THE System SHALL expose a REST API endpoint `PUT /api/v1/workflows/{workflowId}` that accepts an updated Workflow definition and replaces the stored definition.
2. WHEN a Workflow update request is received, THE System SHALL apply the same validation rules as Workflow creation (supported Trigger types, supported Action types).
3. WHEN a Workflow is updated successfully, THE System SHALL record the update timestamp in the Workflow record.
4. THE System SHALL expose a REST API endpoint `PATCH /api/v1/workflows/{workflowId}/status` that allows an Admin to set the Workflow status to `ACTIVE` or `INACTIVE`.
5. WHILE a Workflow status is `INACTIVE`, THE System SHALL exclude it from Flow_Engine evaluation.
6. IF a Workflow update request references a non-existent Workflow ID, THEN THE System SHALL return HTTP 404.

---

### Requirement 15: Flow Engine — Trigger Evaluation and Action Execution

**User Story:** As a Business_Customer, I want incoming WhatsApp messages to automatically trigger the correct workflow actions, so that my customers receive timely automated responses.

#### Acceptance Criteria

1. WHEN the Flow_Engine receives a routed `messages` event, THE System SHALL evaluate all `ACTIVE` Workflows associated with the recipient WABA ID against the event.
2. WHEN a Workflow's Trigger of type `KEYWORD_MATCH` is evaluated, THE System SHALL match the trigger keyword against the inbound message body using case-insensitive exact match.
3. WHEN a Workflow Trigger condition is satisfied, THE System SHALL execute all Actions defined in the Workflow in the order they are stored.
4. WHEN an Action of type `SEND_TEXT_MESSAGE` is executed, THE System SHALL send the configured message text to the sender's phone number via the WhatsApp Cloud API using the Business_Customer's Business_Token.
5. WHEN an Action of type `SEND_TEMPLATE_MESSAGE` is executed, THE System SHALL send the configured approved template to the sender via the WhatsApp Cloud API.
6. IF a WhatsApp Cloud API call during Action execution fails, THEN THE System SHALL retry up to 3 times with exponential backoff and log the failure with the Workflow ID, Action type, and error response.
7. THE System SHALL complete Trigger evaluation and Action execution within 2 seconds of receiving the routed event under normal operating conditions.
8. THE System SHALL log the Workflow ID, Trigger type, matched event ID, and execution result for every Workflow evaluation.

---

### Requirement 16: Onboarding Event Logging

**User Story:** As an Admin, I want all onboarding-related events to be logged, so that I can audit the onboarding history for any Business_Customer.

#### Acceptance Criteria

1. THE System SHALL log an event record for each of the following onboarding transitions: signup initiated, token exchange attempted, token exchange succeeded, token exchange failed, phone registration attempted, phone registration succeeded, phone registration failed, webhook subscription attempted, webhook subscription succeeded, webhook subscription failed, onboarding completed.
2. WHEN an onboarding event is logged, THE System SHALL include the WABA ID, event type, timestamp, and outcome (success or failure with error detail) in the log record.
3. THE System SHALL expose a REST API endpoint `GET /api/v1/onboarding/{wabaId}/events` that returns the full onboarding event history for the specified WABA ID, accessible to Admin role only.
4. THE System SHALL retain onboarding event log records for a minimum of 1 year.

---

### Requirement 17: System Monitoring and Alerting

**User Story:** As an Admin, I want the system to expose health and metrics endpoints, so that I can monitor platform availability and performance.

#### Acceptance Criteria

1. THE System SHALL expose a health check endpoint at `GET /actuator/health` that returns the current status of the application and its dependencies (database, Meta API connectivity).
2. THE System SHALL expose application metrics via Spring Boot Actuator at `GET /actuator/metrics`, including JVM metrics, HTTP request counts, and error rates.
3. WHEN the onboarding failure rate for token exchange exceeds 10% within a 5-minute window, THE System SHALL emit a WARNING level log entry with the failure count and rate.
4. WHEN the system uptime drops below 99% over a rolling 7-day window, THE System SHALL emit an ALERT level log entry.
5. THE System SHALL log all outbound Meta Graph API and WhatsApp Cloud API requests with the endpoint called, HTTP status code, and response latency in milliseconds.

---

### Requirement 18: API Versioning and Idempotency

**User Story:** As a platform operator, I want all APIs to be versioned and support idempotent operations, so that clients can safely retry requests without causing duplicate side effects.

#### Acceptance Criteria

1. THE System SHALL prefix all public REST API endpoints with `/api/v1/` to support future versioning.
2. WHEN an onboarding API request includes an `Idempotency-Key` header, THE System SHALL use the key to detect and deduplicate repeated requests, returning the original response for duplicate submissions.
3. THE System SHALL store Idempotency_Key values with a TTL of 24 hours in the database to support deduplication within that window.
4. IF an onboarding request is received for a WABA ID that already has a `COMPLETED` onboarding record and no Idempotency_Key is provided, THEN THE System SHALL return HTTP 409 with a message indicating the WABA is already onboarded.
5. THE System SHALL return consistent HTTP status codes across all endpoints: 200 for success, 201 for resource creation, 400 for validation errors, 401 for unauthenticated requests, 403 for unauthorized requests, 404 for not found, 409 for conflicts, 422 for unprocessable entity, 502 for upstream API failures.

---

### Requirement 19: Role-Based Access Control

**User Story:** As a platform operator, I want the system to enforce role-based access control, so that Business_Customers can only access their own data and Admins can manage the full platform.

#### Acceptance Criteria

1. THE System SHALL enforce authentication on all API endpoints except the Meta webhook verification endpoint and the health check endpoint.
2. THE System SHALL support two roles: `ADMIN` and `BUSINESS_CUSTOMER`.
3. WHILE a user has the `BUSINESS_CUSTOMER` role, THE System SHALL restrict API access to resources associated with that user's WABA ID only.
4. WHILE a user has the `ADMIN` role, THE System SHALL permit access to all resources across all WABA IDs.
5. IF an authenticated user attempts to access a resource belonging to a different WABA ID without the `ADMIN` role, THEN THE System SHALL return HTTP 403.
6. THE System SHALL log all authorization failures with the requesting user ID, requested resource, and timestamp.

---

### Requirement 20: Deployment and Environment Configuration

**User Story:** As a platform operator, I want the system to support multiple deployment environments with feature flags, so that new features can be safely tested before production rollout.

#### Acceptance Criteria

1. THE System SHALL support distinct configuration profiles for `development`, `staging`, and `production` environments using Spring Boot profiles.
2. THE System SHALL externalize all environment-specific configuration (database credentials, Meta App ID, API keys, webhook verification token) via environment variables or a secrets manager, with no secrets committed to source control.
3. THE System SHALL support feature flags that allow individual features (e.g., Flow Builder, Embedded Signup) to be enabled or disabled per environment without redeployment.
4. THE System SHALL include a CI/CD pipeline configuration that runs automated tests and performs deployment to the target environment on successful builds.
5. WHEN the application starts, THE System SHALL validate that all required environment variables are present and fail fast with a descriptive error message if any are missing.
