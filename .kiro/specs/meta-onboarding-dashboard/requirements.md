# Requirements Document

## Introduction

This feature adds a Meta Embedded Signup onboarding module to the existing React frontend. Before a business user can access the Flow Builder dashboard, they must complete a guided onboarding flow that connects their WhatsApp Business Account (WABA) via Meta's Embedded Signup popup. The module acts as the application entry point after authentication, captures the resulting token code and WABA identifiers, submits them to the Spring Boot backend onboarding API, and tracks pipeline progress until the user is redirected to the Flow Builder.

The backend (Spring Boot) and Flow Builder frontend already exist. This feature adds the missing onboarding layer between login and the Flow Builder.

---

## Glossary

- **Onboarding_Dashboard**: The React page that presents the "Connect WhatsApp Business" UI and initiates Meta Embedded Signup.
- **Onboarding_Status_Page**: The React page that polls and displays the backend onboarding pipeline progress after signup data is submitted.
- **Meta_Signup_SDK**: The Facebook JavaScript SDK used to launch the Meta Embedded Signup popup.
- **Token_Code**: The short-lived, single-use authorization code returned by Meta after a successful Embedded Signup session; must be forwarded to the backend immediately.
- **WABA_ID**: WhatsApp Business Account identifier returned by Meta via the `message` event during Embedded Signup.
- **Phone_Number_ID**: The WhatsApp phone number identifier returned by Meta via the `message` event during Embedded Signup.
- **Onboarding_Payload**: The combined object containing Token_Code, WABA_ID, and Phone_Number_ID sent to the backend callback API.
- **Onboarding_Store**: The Zustand store slice that manages onboarding state, actions, and API calls.
- **Router_Guard**: The React Router component that enforces onboarding-status-based access control for all protected routes.
- **Onboarding_Status**: An enumerated value representing the current state of a user's onboarding pipeline: `NOT_STARTED`, `IN_PROGRESS`, or `COMPLETED`.
- **Backend_Onboarding_API**: The existing Spring Boot endpoint that accepts the Onboarding_Payload and drives the onboarding pipeline (token exchange, phone registration, webhook subscription).
- **Flow_Builder**: The existing React dashboard at `/flows` that users access after successful onboarding.

---

## Requirements

### Requirement 1: Routing and Access Control

**User Story:** As a business user, I want the application to automatically route me to the correct page based on my onboarding status, so that I cannot accidentally access the Flow Builder before my WhatsApp Business Account is connected.

#### Acceptance Criteria

1. WHEN an authenticated user navigates to any protected route and their Onboarding_Status is `NOT_STARTED`, THE Router_Guard SHALL redirect the user to `/onboarding`.
2. WHEN an authenticated user navigates to any protected route and their Onboarding_Status is `IN_PROGRESS`, THE Router_Guard SHALL redirect the user to `/onboarding/status`.
3. WHEN an authenticated user navigates to any protected route and their Onboarding_Status is `COMPLETED`, THE Router_Guard SHALL allow access to the requested route.
4. WHEN an unauthenticated user navigates to any protected route, THE Router_Guard SHALL redirect the user to `/login`.
5. THE Router_Guard SHALL determine Onboarding_Status by calling the Backend_Onboarding_API status endpoint on each protected route mount.
6. WHILE the Router_Guard is fetching Onboarding_Status, THE Router_Guard SHALL display a loading indicator and SHALL NOT render the protected route content.
7. IF the Backend_Onboarding_API status endpoint returns an error, THEN THE Router_Guard SHALL treat Onboarding_Status as `NOT_STARTED` and redirect the user to `/onboarding`.

---

### Requirement 2: Onboarding Dashboard Page

**User Story:** As a business user, I want a clear and welcoming onboarding page, so that I understand what connecting my WhatsApp Business Account involves and can start the process with confidence.

#### Acceptance Criteria

1. THE Onboarding_Dashboard SHALL display a page title of "Connect WhatsApp Business".
2. THE Onboarding_Dashboard SHALL display a concise description explaining that connecting a WhatsApp Business Account enables automated messaging workflows.
3. THE Onboarding_Dashboard SHALL display a primary call-to-action button labelled "Connect with Meta".
4. WHEN the user's Onboarding_Status is `NOT_STARTED`, THE Onboarding_Dashboard SHALL render the "Connect with Meta" button in an enabled state.
5. WHILE the Meta_Signup_SDK is loading, THE Onboarding_Dashboard SHALL display a loading indicator on the "Connect with Meta" button and SHALL disable the button.
6. IF a previous onboarding attempt resulted in an error, THEN THE Onboarding_Dashboard SHALL display a descriptive error message and a "Try Again" button.
7. WHERE the optional reconnect enhancement is enabled, THE Onboarding_Dashboard SHALL display a "Reconnect Account" option for users whose Onboarding_Status is `COMPLETED`.

---

### Requirement 3: Meta Embedded Signup SDK Integration

**User Story:** As a business user, I want the Meta Embedded Signup popup to launch when I click the connect button, so that I can authenticate with Meta and configure my WhatsApp Business Account without leaving the application.

#### Acceptance Criteria

1. WHEN the Onboarding_Dashboard mounts, THE Meta_Signup_SDK SHALL be loaded from the Facebook JavaScript SDK CDN using the App ID and Graph API version defined in environment variables.
2. WHEN the Meta_Signup_SDK has finished loading, THE Meta_Signup_SDK SHALL be initialized with the configured App ID and Graph API version.
3. WHEN the user clicks "Connect with Meta", THE Meta_Signup_SDK SHALL launch the Embedded Signup popup using the Configuration ID defined in environment variables.
4. WHEN the Meta Embedded Signup popup closes, THE Meta_Signup_SDK SHALL invoke the login callback with the session response.
5. IF the Meta Embedded Signup popup is closed by the user without completing signup, THEN THE Onboarding_Dashboard SHALL display a cancellation message and re-enable the "Connect with Meta" button.
6. THE Meta_Signup_SDK SHALL validate that `message` events originate from `https://www.facebook.com` before processing them.

---

### Requirement 4: Onboarding Data Capture

**User Story:** As a developer, I want the frontend to reliably capture all required onboarding identifiers from Meta's SDK responses, so that a complete Onboarding_Payload can be assembled and sent to the backend.

#### Acceptance Criteria

1. WHEN the Meta_Signup_SDK login callback fires with a successful response, THE Onboarding_Store SHALL extract and store the Token_Code from the callback's `authResponse.code` field.
2. WHEN a `message` event is received from `https://www.facebook.com` during the Embedded Signup session, THE Onboarding_Store SHALL extract and store the WABA_ID and Phone_Number_ID from the event data.
3. WHEN both the Token_Code and the WABA_ID are available in the Onboarding_Store, THE Onboarding_Store SHALL assemble the Onboarding_Payload containing Token_Code, WABA_ID, and Phone_Number_ID.
4. THE Onboarding_Store SHALL NOT persist the Token_Code to `localStorage` or `sessionStorage`.
5. IF the login callback response status is not `connected`, THEN THE Onboarding_Store SHALL set an error state with the message "Meta authentication did not complete. Please try again."

---

### Requirement 5: Backend Communication

**User Story:** As a developer, I want the frontend to immediately submit the Onboarding_Payload to the backend, so that the Token_Code is exchanged before it expires.

#### Acceptance Criteria

1. WHEN the Onboarding_Payload is assembled, THE Onboarding_Store SHALL submit it to the Backend_Onboarding_API callback endpoint within the same event loop tick.
2. THE Onboarding_Store SHALL include the JWT authentication token in the `Authorization` header of the Backend_Onboarding_API request.
3. WHEN the Backend_Onboarding_API returns a 2xx response, THE Onboarding_Store SHALL set Onboarding_Status to `IN_PROGRESS` and navigate the user to `/onboarding/status`.
4. IF the Backend_Onboarding_API returns a 4xx or 5xx response, THEN THE Onboarding_Store SHALL set an error state with a descriptive message derived from the response body and SHALL NOT navigate away from the Onboarding_Dashboard.
5. IF the Backend_Onboarding_API request times out after 10 seconds, THEN THE Onboarding_Store SHALL set an error state with the message "The request timed out. Please try again."

---

### Requirement 6: Onboarding State Management

**User Story:** As a developer, I want a dedicated Zustand store for onboarding state, so that onboarding data and actions are isolated from the existing workflow store and accessible across all onboarding components.

#### Acceptance Criteria

1. THE Onboarding_Store SHALL maintain the following state fields: `wabaId` (string), `phoneNumberId` (string), `onboardingStatus` (Onboarding_Status enum), `isLoading` (boolean), and `error` (string or null).
2. THE Onboarding_Store SHALL expose the following actions: `startSignup`, `storeMetaResponse`, `submitOnboardingPayload`, and `fetchOnboardingStatus`.
3. WHEN `fetchOnboardingStatus` is called, THE Onboarding_Store SHALL call the Backend_Onboarding_API status endpoint and update `onboardingStatus` with the returned value.
4. WHEN `startSignup` is called, THE Onboarding_Store SHALL set `isLoading` to `true` and `error` to `null`.
5. WHEN any action completes or fails, THE Onboarding_Store SHALL set `isLoading` to `false`.
6. THE Onboarding_Store SHALL persist `wabaId` and `onboardingStatus` to `localStorage` under the keys `smartx_waba_id` and `smartx_onboarding_status` respectively, so that the Router_Guard can perform an optimistic check before the API call resolves.

---

### Requirement 7: Onboarding Status Tracking Page

**User Story:** As a business user, I want to see the progress of my onboarding pipeline after submitting my Meta credentials, so that I know whether my WhatsApp Business Account is being set up correctly.

#### Acceptance Criteria

1. THE Onboarding_Status_Page SHALL display three named pipeline stages: "Token Exchange", "Phone Registration", and "Webhook Subscription".
2. WHEN a pipeline stage is in progress, THE Onboarding_Status_Page SHALL display a spinning loading indicator next to that stage.
3. WHEN a pipeline stage has completed successfully, THE Onboarding_Status_Page SHALL display a green checkmark icon next to that stage.
4. WHEN a pipeline stage has failed, THE Onboarding_Status_Page SHALL display a red error icon and a descriptive failure message next to that stage.
5. WHILE Onboarding_Status is `IN_PROGRESS`, THE Onboarding_Status_Page SHALL poll the Backend_Onboarding_API status endpoint every 3 seconds.
6. WHEN Onboarding_Status transitions to `COMPLETED`, THE Onboarding_Status_Page SHALL stop polling and navigate the user to `/flows`.
7. WHEN Onboarding_Status transitions to a failed terminal state, THE Onboarding_Status_Page SHALL stop polling and display a "Retry" button.
8. WHEN the user clicks "Retry", THE Onboarding_Status_Page SHALL navigate the user back to `/onboarding` and reset the Onboarding_Store error state.
9. THE Onboarding_Status_Page SHALL stop polling when the component unmounts.

---

### Requirement 8: Post-Onboarding Redirect and Flow Builder Integration

**User Story:** As a business user, I want to be automatically redirected to the Flow Builder after onboarding completes, so that I can immediately start building WhatsApp automation workflows.

#### Acceptance Criteria

1. WHEN Onboarding_Status transitions to `COMPLETED`, THE Onboarding_Status_Page SHALL navigate the user to `/flows`.
2. WHEN the user arrives at `/flows` after onboarding, THE Flow_Builder SHALL read the WABA_ID from `localStorage` under the key `smartx_waba_id` and use it as the default WABA context for new workflows.
3. THE Onboarding_Store SHALL write the WABA_ID to `localStorage` under the key `wabaId` upon successful onboarding so that the existing workflow store can read it without modification.
4. THE existing workflow store and workflow service SHALL NOT require modification to support the onboarded WABA context.

---

### Requirement 9: Environment Configuration

**User Story:** As a developer, I want all Meta SDK configuration values to be sourced from environment variables, so that the application can be deployed to different environments without code changes.

#### Acceptance Criteria

1. THE Meta_Signup_SDK SHALL read the Meta App ID from the environment variable `VITE_META_APP_ID`.
2. THE Meta_Signup_SDK SHALL read the Meta Configuration ID from the environment variable `VITE_META_CONFIG_ID`.
3. THE Meta_Signup_SDK SHALL read the Graph API version from the environment variable `VITE_META_GRAPH_API_VERSION`, defaulting to `v21.0` if the variable is not set.
4. IF `VITE_META_APP_ID` or `VITE_META_CONFIG_ID` is not set at build time, THEN THE Onboarding_Dashboard SHALL display a configuration error message and SHALL disable the "Connect with Meta" button.
5. THE `.env.example` file SHALL be updated to document `VITE_META_APP_ID`, `VITE_META_CONFIG_ID`, and `VITE_META_GRAPH_API_VERSION`.

---

### Requirement 10: Error Handling

**User Story:** As a business user, I want clear and actionable error messages when something goes wrong during onboarding, so that I know what happened and what to do next.

#### Acceptance Criteria

1. WHEN the user closes the Meta Embedded Signup popup without completing signup, THE Onboarding_Dashboard SHALL display the message "Signup was cancelled. Click 'Connect with Meta' to try again."
2. IF the Backend_Onboarding_API returns a 401 response, THEN THE Onboarding_Store SHALL clear the JWT token from `localStorage` and redirect the user to `/login`.
3. IF the Backend_Onboarding_API returns a 409 response indicating the WABA is already onboarded, THEN THE Onboarding_Store SHALL set Onboarding_Status to `COMPLETED` and navigate the user to `/flows`.
4. WHEN a pipeline stage fails on the Onboarding_Status_Page, THE Onboarding_Status_Page SHALL display the failure reason returned by the Backend_Onboarding_API alongside the failed stage.
5. IF a `message` event is received from an origin other than `https://www.facebook.com`, THEN THE Onboarding_Store SHALL ignore the event and SHALL NOT update any state.
6. WHEN any error state is set in the Onboarding_Store, THE Onboarding_Dashboard SHALL display the error message in a visually distinct error banner.

---

### Requirement 11: Security

**User Story:** As a security-conscious developer, I want the onboarding flow to follow secure coding practices, so that sensitive tokens are not exposed and the application is not vulnerable to cross-origin attacks.

#### Acceptance Criteria

1. THE Onboarding_Store SHALL NOT write the Token_Code to `localStorage`, `sessionStorage`, or any browser storage mechanism.
2. WHEN the Onboarding_Payload is assembled, THE Onboarding_Store SHALL submit it to the backend immediately and discard the Token_Code from in-memory state after the request is dispatched.
3. THE Meta_Signup_SDK SHALL only process `message` events whose `origin` property exactly matches `https://www.facebook.com`.
4. THE Backend_Onboarding_API requests SHALL be made over HTTPS in all non-localhost environments.
5. THE Onboarding_Store SHALL include the JWT token in the `Authorization: Bearer` header for all Backend_Onboarding_API requests and SHALL NOT include it as a query parameter.

---

### Requirement 12: Optional Enhancements

**User Story:** As a product owner, I want optional enhancements to be clearly defined, so that they can be implemented in future iterations without rework.

#### Acceptance Criteria

1. WHERE the reconnect enhancement is enabled, THE Onboarding_Dashboard SHALL display a "Reconnect Account" button for users whose Onboarding_Status is `COMPLETED`, allowing them to re-initiate Meta Embedded Signup.
2. WHERE multi-account support is enabled, THE Onboarding_Store SHALL support storing and switching between multiple WABA_IDs associated with the authenticated user.
3. WHERE onboarding analytics are enabled, THE Onboarding_Dashboard SHALL emit a completion event with a timestamp when Onboarding_Status transitions to `COMPLETED`.
4. WHERE draft recovery is enabled, THE Onboarding_Store SHALL persist partial onboarding state (WABA_ID, Phone_Number_ID) to `sessionStorage` and restore it if the user returns to the Onboarding_Dashboard within the same browser session.
