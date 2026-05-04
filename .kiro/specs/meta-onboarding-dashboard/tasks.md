# Implementation Plan: Meta Onboarding Dashboard

## Overview

Implement the Meta Embedded Signup onboarding module as a new layer between authentication and the Flow Builder. The work introduces a dedicated Zustand store, an Axios service, a router guard, two new pages, and routing updates — without modifying the existing `workflowStore.js` or `workflowService.js`.

All new files follow the conventions established by `workflowService.js`, `workflowStore.js`, `ProtectedRoute.jsx`, and the existing test suite (Vitest + Testing Library + MSW + fast-check).

## Tasks

- [x] 1. Update environment configuration
  - Add `VITE_META_APP_ID`, `VITE_META_CONFIG_ID`, and `VITE_META_GRAPH_API_VERSION` entries to `Frontend/.env.example` with descriptive comments
  - `VITE_META_GRAPH_API_VERSION` should document the default value of `v21.0`
  - _Requirements: 9.5_

- [x] 2. Implement `onboardingService.js`
  - [x] 2.1 Create `Frontend/src/services/onboardingService.js`
    - Create a dedicated `axios` instance with `baseURL: import.meta.env.VITE_API_BASE_URL ?? ''` and `timeout: 10000`
    - Add a request interceptor that reads `localStorage['smartx_auth_token']` and attaches `Authorization: Bearer <token>` to every request; do NOT include the token as a query parameter
    - Add a response interceptor that on 401 clears `localStorage['smartx_auth_token']` and sets `window.location.href = '/login'`
    - Export `onboardingService` with two methods:
      - `getStatus(wabaId)` → `GET /api/v1/onboarding/${wabaId}/status`
      - `submitCallback(payload)` → `POST /api/v1/onboarding/callback`
    - _Requirements: 5.2, 10.2, 11.4, 11.5_

  - [x] 2.2 Write unit tests for `onboardingService`
    - Create `Frontend/src/__tests__/unit/onboardingService.test.js`
    - Test that `getStatus` calls `GET /api/v1/onboarding/:wabaId/status`
    - Test that `submitCallback` calls `POST /api/v1/onboarding/callback` with the payload
    - Test that the axios instance timeout is 10 000 ms
    - Use MSW to intercept requests (follow the pattern in `workflowService.test.js`)
    - _Requirements: 5.5_

  - [x] 2.3 Write property test for JWT in every API request (Property 6)
    - Create or extend `Frontend/src/__tests__/unit/onboardingService.test.js`
    - **Property 6: JWT is included in every onboarding API request**
    - Use `fc.stringMatching(/^[A-Za-z0-9._-]{1,64}$/)` for JWT values
    - Assert `Authorization: Bearer <token>` header is present on both `getStatus` and `submitCallback` for any token value
    - Assert no `Authorization` header when no token is stored
    - Tag: `// Feature: meta-onboarding-dashboard, Property 6: JWT in every API request`
    - **Validates: Requirements 5.2, 11.5**

- [x] 3. Implement `onboardingStore.js`
  - [x] 3.1 Create `Frontend/src/store/onboardingStore.js`
    - Use `zustand`'s `create` (same import as `workflowStore.js`)
    - Define initial state: `wabaId: ''`, `phoneNumberId: ''`, `onboardingStatus: 'NOT_STARTED'`, `isLoading: false`, `error: null`
    - Persist `wabaId` to `localStorage['smartx_waba_id']` and `localStorage['wabaId']` whenever it is set
    - Persist `onboardingStatus` to `localStorage['smartx_onboarding_status']` whenever it changes
    - Implement `startSignup()`: sets `isLoading: true`, `error: null`
    - Implement `storeMetaResponse({ wabaId, phoneNumberId })`: stores identifiers in state and persists `wabaId` to localStorage
    - Implement `submitOnboardingPayload(code)`:
      - Assembles `{ wabaId, phoneNumberId, code }` from current state
      - Calls `onboardingService.submitCallback(payload)` immediately
      - On 2xx: sets `onboardingStatus: 'IN_PROGRESS'`, persists to localStorage, sets `isLoading: false`
      - On 409: sets `onboardingStatus: 'COMPLETED'`, persists to localStorage, sets `isLoading: false`
      - On 4xx/5xx: sets `error` from response body, sets `isLoading: false`
      - On timeout: sets `error: 'The request timed out. Please try again.'`, sets `isLoading: false`
      - Does NOT write `code` to any store field or browser storage; discards it after the request is dispatched
    - Implement `fetchOnboardingStatus(wabaId)`:
      - Calls `onboardingService.getStatus(wabaId)`
      - On success: updates `onboardingStatus` from response, persists to localStorage, sets `isLoading: false`
      - On error: sets `onboardingStatus: 'NOT_STARTED'`, sets `isLoading: false`
    - Implement `resetError()`: sets `error: null`
    - _Requirements: 4.1–4.5, 5.1–5.5, 6.1–6.6, 10.2, 10.3, 11.1, 11.2_

  - [x] 3.2 Write unit tests for `onboardingStore`
    - Create `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - Test initial state shape has all required fields with correct defaults
    - Test `startSignup` sets `isLoading: true` and `error: null`
    - Test successful `submitOnboardingPayload` sets status to `IN_PROGRESS`
    - Test 401 response clears JWT and redirects to `/login`
    - Test 409 response sets status to `COMPLETED`
    - Test timeout sets `error` to the exact timeout message string
    - Test non-`connected` Meta callback status sets the exact auth-failed error message
    - Test `resetError` clears the error field
    - Use MSW to mock the backend; follow the pattern in `authInterceptor.test.js`
    - _Requirements: 4.5, 5.3, 5.4, 5.5, 6.1–6.5, 10.2, 10.3_

  - [x] 3.3 Write property test: non-Facebook origins ignored (Property 2)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 2: Message events from non-Facebook origins are ignored**
    - Use `fc.webUrl()` filtered to exclude `https://www.facebook.com`
    - Dispatch a synthetic `message` event with the arbitrary origin; assert store state is unchanged
    - Tag: `// Feature: meta-onboarding-dashboard, Property 2: Non-Facebook origins ignored`
    - **Validates: Requirements 3.6, 10.5, 11.3**

  - [x] 3.4 Write property test: message event data captured faithfully (Property 3)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 3: Meta message event data is captured faithfully**
    - Use `fc.string()` for `wabaId` and `phoneNumberId`
    - Dispatch a valid `message` event from `https://www.facebook.com`; assert store fields match exactly
    - Tag: `// Feature: meta-onboarding-dashboard, Property 3: Message event data captured faithfully`
    - **Validates: Requirements 4.2**

  - [x] 3.5 Write property test: payload contains all required fields (Property 4)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 4: Onboarding payload contains all required fields**
    - Use `fc.string()` for `code`, `wabaId`, `phoneNumberId`
    - Intercept the `submitCallback` call and assert the payload contains all three fields with exact values
    - Tag: `// Feature: meta-onboarding-dashboard, Property 4: Payload contains all required fields`
    - **Validates: Requirements 4.3**

  - [x] 3.6 Write property test: token code never in browser storage (Property 5)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 5: Token code is never written to browser storage**
    - Use `fc.string()` for token code values
    - After `submitOnboardingPayload` is called, scan all `localStorage` and `sessionStorage` keys for the token code value
    - Assert neither storage contains the code under any key
    - Tag: `// Feature: meta-onboarding-dashboard, Property 5: Token code never in browser storage`
    - **Validates: Requirements 4.4, 11.1, 11.2**

  - [x] 3.7 Write property test: API errors set error state without navigation (Property 7)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 7: API errors set error state without navigation**
    - Use `fc.integer({ min: 400, max: 599 })` for HTTP status codes (excluding 401 and 409 which have special handling)
    - Assert `error` is non-null and `window.location.href` has not changed to `/flows` or `/onboarding/status`
    - Tag: `// Feature: meta-onboarding-dashboard, Property 7: API errors set error state without navigation`
    - **Validates: Requirements 5.4**

  - [x] 3.8 Write property test: `fetchOnboardingStatus` maps API response (Property 8)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 8: fetchOnboardingStatus maps API response to store state**
    - Use `fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'INITIATED', 'TOKEN_EXCHANGED', 'PHONE_REGISTERED', 'COMPLETED', 'WEBHOOK_SUBSCRIBED')` for status values
    - Assert `onboardingStatus` in the store equals the value returned by the API
    - Tag: `// Feature: meta-onboarding-dashboard, Property 8: fetchOnboardingStatus maps API response`
    - **Validates: Requirements 6.3**

  - [x] 3.9 Write property test: `isLoading` is false after any action (Property 9)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 9: isLoading is false after any action completes**
    - Use `fc.constantFrom('startSignup', 'fetchOnboardingStatus', 'submitOnboardingPayload')` for action names
    - After each action resolves or rejects, assert `isLoading === false`
    - Tag: `// Feature: meta-onboarding-dashboard, Property 9: isLoading is false after any action`
    - **Validates: Requirements 6.5**

  - [x] 3.10 Write property test: `wabaId` and `onboardingStatus` persisted to localStorage (Property 10)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 10: wabaId and onboardingStatus are persisted to localStorage**
    - Use `fc.string()` for `wabaId` and `fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')` for status
    - After setting values via store actions, assert `localStorage['smartx_waba_id']` and `localStorage['smartx_onboarding_status']` match
    - Tag: `// Feature: meta-onboarding-dashboard, Property 10: wabaId and onboardingStatus persisted`
    - **Validates: Requirements 6.6**

  - [x] 3.11 Write property test: `wabaId` written to legacy localStorage key on success (Property 11)
    - Extend `Frontend/src/__tests__/unit/onboardingStore.test.js`
    - **Property 11: wabaId is written to the legacy localStorage key on success**
    - Use `fc.string()` for `wabaId`
    - After `submitOnboardingPayload` succeeds, assert `localStorage['wabaId']` equals the `wabaId`
    - Tag: `// Feature: meta-onboarding-dashboard, Property 11: wabaId written to legacy key on success`
    - **Validates: Requirements 8.3**

- [x] 4. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 5. Implement `OnboardingGuard.jsx`
  - [x] 5.1 Create `Frontend/src/components/OnboardingGuard.jsx`
    - Import `onboardingStore` and `LoadingSpinner`
    - On mount, read `wabaId` from `localStorage['smartx_waba_id']` and call `fetchOnboardingStatus(wabaId)`
    - While `isLoading` is true, render `<LoadingSpinner>` and block the outlet
    - When status resolves:
      - `NOT_STARTED` → `<Navigate to="/onboarding" replace />`
      - `IN_PROGRESS` → `<Navigate to="/onboarding/status" replace />`
      - `COMPLETED` → `<Outlet />`
    - On API error (status treated as `NOT_STARTED`) → `<Navigate to="/onboarding" replace />`
    - _Requirements: 1.1–1.7_

  - [x] 5.2 Write unit tests for `OnboardingGuard`
    - Create `Frontend/src/__tests__/unit/onboardingGuard.test.jsx`
    - Test shows `<LoadingSpinner>` while fetching status
    - Test does not render outlet content while loading
    - Test redirects to `/login` when no JWT is present (handled by `ProtectedRoute` wrapping)
    - Test redirects to `/onboarding` on API error
    - Use `vi.mock` to mock `onboardingStore`
    - _Requirements: 1.6, 1.7_

  - [x] 5.3 Write property test: Router Guard routes by onboarding status (Property 1)
    - Extend `Frontend/src/__tests__/unit/onboardingGuard.test.jsx`
    - **Property 1: Router Guard routes by onboarding status**
    - Use `fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')` for status values
    - Assert correct redirect or outlet render for each status value
    - Tag: `// Feature: meta-onboarding-dashboard, Property 1: Router Guard routes by onboarding status`
    - **Validates: Requirements 1.1, 1.2, 1.3, 1.4**

- [x] 6. Implement `OnboardingDashboard.jsx`
  - [x] 6.1 Create `Frontend/src/pages/OnboardingDashboard.jsx`
    - Display page title "Connect WhatsApp Business" and a concise description about enabling automated messaging workflows
    - Display a primary "Connect with Meta" button
    - On mount, check for `VITE_META_APP_ID` and `VITE_META_CONFIG_ID`; if either is missing, show a configuration error message and disable the button
    - On mount (when env vars are present), inject the Facebook JS SDK `<script>` tag into `document.body` using the App ID and Graph API version from env vars (default `v21.0`)
    - Attach a `window.message` event listener that validates `event.origin === 'https://www.facebook.com'` before calling `onboardingStore.storeMetaResponse`
    - When the SDK script loads, call `FB.init({ appId, version, cookie: true, xfbml: true })`
    - While the SDK is loading, show a loading indicator on the button and disable it
    - When the user clicks "Connect with Meta":
      - Call `onboardingStore.startSignup()`
      - Call `FB.login(callback, { config_id: VITE_META_CONFIG_ID, response_type: 'code' })`
      - In the callback: if `response.authResponse?.code` exists, call `onboardingStore.submitOnboardingPayload(response.authResponse.code)`; otherwise set cancellation message
    - If `response.status !== 'connected'` and no code, display "Signup was cancelled. Click 'Connect with Meta' to try again."
    - Display error banner when `onboardingStore.error` is non-null
    - Remove the `message` event listener and clean up the SDK script on unmount
    - _Requirements: 2.1–2.6, 3.1–3.6, 4.1, 4.5, 9.1–9.4, 10.1, 10.6_

  - [x] 6.2 Write unit tests for `OnboardingDashboard`
    - Create `Frontend/src/__tests__/unit/OnboardingDashboard.test.jsx`
    - Test renders title "Connect WhatsApp Business"
    - Test renders "Connect with Meta" button
    - Test button is disabled while SDK is loading
    - Test shows error banner when store has a non-null error
    - Test shows cancellation message after popup is closed without completing
    - Test shows config error message and disables button when env vars are missing
    - Use `vi.mock` to mock `onboardingStore`; stub `window.FB` for SDK interaction tests
    - _Requirements: 2.1–2.6, 9.4, 10.1, 10.6_

  - [x] 6.3 Write property test: error messages displayed in banner (Property 12)
    - Extend `Frontend/src/__tests__/unit/OnboardingDashboard.test.jsx`
    - **Property 12: Error messages are displayed in the error banner**
    - Use `fc.string({ minLength: 1 })` for error message strings
    - For any non-empty error string in the store, assert the dashboard renders an element containing that exact string
    - Tag: `// Feature: meta-onboarding-dashboard, Property 12: Error messages displayed in banner`
    - **Validates: Requirements 10.6**

- [x] 7. Implement `OnboardingStatusPage.jsx`
  - [x] 7.1 Create `Frontend/src/pages/OnboardingStatusPage.jsx`
    - Display three named pipeline stages: "Token Exchange", "Phone Registration", "Webhook Subscription"
    - Map backend `OnboardingStatus` enum values to stage states using the mapping table from the design document:
      - `INITIATED` → stage 1 in-progress, stages 2–3 pending
      - `TOKEN_EXCHANGED` → stage 1 completed, stage 2 in-progress, stage 3 pending
      - `PHONE_REGISTERED` → stages 1–2 completed, stage 3 in-progress
      - `WEBHOOK_SUBSCRIBED` / `COMPLETED` → all stages completed
      - `TOKEN_EXCHANGE_FAILED` → stage 1 failed, stages 2–3 pending
      - `PHONE_REGISTRATION_FAILED` → stage 1 completed, stage 2 failed, stage 3 pending
      - `WEBHOOK_SUBSCRIPTION_FAILED` → stages 1–2 completed, stage 3 failed
    - For each stage: show a spinning indicator when in-progress, a green checkmark when completed, a red error icon when failed
    - Display the failure reason from the API response alongside the failed stage
    - On mount, start polling `fetchOnboardingStatus` every 3 seconds while status is `IN_PROGRESS` or any non-terminal intermediate state
    - When status transitions to `COMPLETED`, stop polling and navigate to `/flows`
    - When status transitions to a failed terminal state, stop polling and show a "Retry" button
    - When "Retry" is clicked, call `onboardingStore.resetError()` and navigate to `/onboarding`
    - Clear the polling interval on unmount
    - _Requirements: 7.1–7.9, 8.1, 10.4_

  - [x] 7.2 Write unit tests for `OnboardingStatusPage`
    - Create `Frontend/src/__tests__/unit/OnboardingStatusPage.test.jsx`
    - Test renders all three stage names
    - Test shows spinner for in-progress stage
    - Test shows green checkmark for completed stage
    - Test shows red error icon for failed stage
    - Test polls every 3 seconds using `vi.useFakeTimers()`
    - Test stops polling on unmount
    - Test navigates to `/flows` when status becomes `COMPLETED`
    - Test shows "Retry" button on failed terminal state
    - Test "Retry" navigates to `/onboarding` and calls `resetError`
    - Use `vi.mock` to mock `onboardingStore` and `react-router-dom`'s `useNavigate`
    - _Requirements: 7.1–7.9, 8.1_

  - [x] 7.3 Write property test: pipeline failure reason displayed (Property 13)
    - Extend `Frontend/src/__tests__/unit/OnboardingStatusPage.test.jsx`
    - **Property 13: Pipeline stage failure reason is displayed**
    - Use `fc.string({ minLength: 1 })` for `errorDetail` strings
    - For any non-empty `errorDetail` returned by the API for a failed stage, assert the page renders an element containing that exact string
    - Tag: `// Feature: meta-onboarding-dashboard, Property 13: Pipeline failure reason displayed`
    - **Validates: Requirements 10.4**

- [x] 8. Checkpoint — Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Update `App.jsx` routing
  - [x] 9.1 Add `/onboarding` and `/onboarding/status` routes to `Frontend/src/App.jsx`
    - Import `OnboardingGuard`, `OnboardingDashboard`, and `OnboardingStatusPage`
    - Wrap the existing protected routes (`/flows`, `/flows/new`, `/flows/:id`) with `<OnboardingGuard>` nested inside `<ProtectedRoute>`
    - Add `<Route path="/onboarding" element={<OnboardingDashboard />} />` inside `<ProtectedRoute>` but outside `<OnboardingGuard>` (the dashboard itself is accessible without completed onboarding)
    - Add `<Route path="/onboarding/status" element={<OnboardingStatusPage />} />` inside `<ProtectedRoute>` but outside `<OnboardingGuard>`
    - Ensure the root `/` redirect still points to `/flows`
    - _Requirements: 1.1–1.4, 2.1, 7.1_

  - [x] 9.2 Write integration test for routing
    - Create `Frontend/src/__tests__/integration/onboardingRouting.test.jsx`
    - Test that a user with `NOT_STARTED` status is redirected from `/flows` to `/onboarding`
    - Test that a user with `IN_PROGRESS` status is redirected from `/flows` to `/onboarding/status`
    - Test that a user with `COMPLETED` status can access `/flows`
    - Test that an unauthenticated user is redirected to `/login`
    - Use `MemoryRouter` with initial entries to simulate navigation
    - _Requirements: 1.1–1.4_

- [x] 10. Final checkpoint — Ensure all tests pass
  - Run `vitest --run` from the `Frontend` directory and confirm all tests pass.
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP delivery
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at logical boundaries
- Property tests validate universal correctness invariants; unit tests validate concrete examples and edge cases
- The existing `workflowStore.js` and `workflowService.js` must NOT be modified
- The `code` field from Meta's callback must never be written to any store field or browser storage — hold it only as a local variable and pass it directly to `submitOnboardingPayload`
- The Facebook JS SDK is loaded via a dynamic `<script>` tag (not bundled via npm) to match Meta's recommended integration pattern
