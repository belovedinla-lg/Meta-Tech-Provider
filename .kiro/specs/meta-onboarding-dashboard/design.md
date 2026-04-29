# Design Document: Meta Onboarding Dashboard

## Overview

This feature adds a Meta Embedded Signup onboarding module that sits between the login page and the Flow Builder. After a user authenticates, they are routed through a guided onboarding flow that connects their WhatsApp Business Account (WABA) via Meta's Embedded Signup popup. The module captures the resulting token code and WABA identifiers, submits them to the Spring Boot backend, and tracks pipeline progress until the user is redirected to the Flow Builder.

The design introduces three new React pages, one new Zustand store, one new service module, and an enhanced router guard — all without modifying the existing `workflowStore.js` or `workflowService.js`.

### Key Design Decisions

- **Isolated Zustand store**: Onboarding state is kept in a dedicated `onboardingStore.js` to avoid coupling with the existing workflow store. The two stores share `localStorage` keys (`wabaId`, `smartx_waba_id`) as the integration contract.
- **Script-tag SDK loading**: The Facebook JS SDK is loaded dynamically via a `<script>` tag injected into `document.body` on component mount, matching Meta's recommended integration pattern and keeping the SDK out of the Vite bundle.
- **Optimistic localStorage check**: The Router Guard reads `smartx_onboarding_status` from `localStorage` before the API call resolves, enabling instant redirects without a loading flash for returning users.
- **Token code never persisted**: The `code` field from Meta's callback is held only in a transient local variable and submitted to the backend immediately; it is never written to any store field or browser storage.

---

## Architecture

The onboarding module integrates into the existing React application as a new layer between authentication and the Flow Builder.

```mermaid
flowchart TD
    A[User visits protected route] --> B{ProtectedRoute\nhas JWT?}
    B -- No --> C[/login]
    B -- Yes --> D[OnboardingGuard\nfetch status]
    D -- NOT_STARTED --> E[/onboarding]
    D -- IN_PROGRESS --> F[/onboarding/status]
    D -- COMPLETED --> G[Protected Route Content]

    E --> H[Meta Embedded Signup Popup]
    H -- success --> I[submitOnboardingPayload\nPOST /api/v1/onboarding/callback]
    I -- 201 Created --> F
    F --> J[Poll GET /api/v1/onboarding/:wabaId/status\nevery 3s]
    J -- COMPLETED --> K[/flows]
    J -- FAILED --> L[Retry → /onboarding]
```

### Component Hierarchy

```
App
├── /login              → LoginRedirect (existing)
├── ProtectedRoute      → checks JWT (existing)
│   └── OnboardingGuard → NEW: checks onboarding status
│       ├── /onboarding         → OnboardingDashboard (NEW)
│       ├── /onboarding/status  → OnboardingStatusPage (NEW)
│       └── /flows              → WorkflowList (existing)
│           └── /flows/:id      → FlowBuilder (existing)
└── *                   → NotFound (existing)
```

---

## Components and Interfaces

### New Files

| File | Purpose |
|------|---------|
| `Frontend/src/store/onboardingStore.js` | Zustand store for all onboarding state and actions |
| `Frontend/src/services/onboardingService.js` | Axios calls to the onboarding backend API |
| `Frontend/src/pages/OnboardingDashboard.jsx` | "Connect WhatsApp Business" page with Meta SDK integration |
| `Frontend/src/pages/OnboardingStatusPage.jsx` | Pipeline progress tracking page with polling |
| `Frontend/src/components/OnboardingGuard.jsx` | Router guard that enforces onboarding status |

### Modified Files

| File | Change |
|------|--------|
| `Frontend/src/App.jsx` | Add `/onboarding` and `/onboarding/status` routes; wrap protected routes with `OnboardingGuard` |
| `Frontend/.env.example` | Add `VITE_META_APP_ID`, `VITE_META_CONFIG_ID`, `VITE_META_GRAPH_API_VERSION` |

### OnboardingGuard Component

```jsx
// Props: none
// Reads: onboardingStore.onboardingStatus, onboardingStore.fetchOnboardingStatus
// Renders: LoadingSpinner | <Navigate> | <Outlet>
function OnboardingGuard()
```

Behaviour:
1. On mount, calls `fetchOnboardingStatus(wabaId)` where `wabaId` is read from `localStorage.smartx_waba_id`.
2. While loading, renders `<LoadingSpinner>` and blocks the outlet.
3. Routes based on resolved status (see routing table in Requirements 1.1–1.4).
4. On API error, treats status as `NOT_STARTED`.

### OnboardingDashboard Page

```jsx
// Route: /onboarding
// Reads: onboardingStore.isLoading, onboardingStore.error
// Actions: onboardingStore.startSignup
function OnboardingDashboard()
```

Responsibilities:
- Injects the Facebook JS SDK script on mount.
- Attaches a `message` event listener that validates origin and extracts WABA_ID / Phone_Number_ID.
- Calls `FB.login()` with the configured `config_id` when the user clicks "Connect with Meta".
- Delegates all state transitions to `onboardingStore`.

### OnboardingStatusPage

```jsx
// Route: /onboarding/status
// Reads: onboardingStore.onboardingStatus, onboardingStore.isLoading, onboardingStore.error
// Actions: onboardingStore.fetchOnboardingStatus, onboardingStore.resetError
function OnboardingStatusPage()
```

Responsibilities:
- Polls `fetchOnboardingStatus` every 3 seconds while status is `IN_PROGRESS` or any non-terminal intermediate state.
- Maps backend `OnboardingStatus` enum values to the three UI pipeline stages.
- Clears the interval on unmount.
- Navigates to `/flows` on `COMPLETED`.

### onboardingService.js

```js
// Thin Axios wrapper — reuses the same axios instance pattern as workflowService.js
const onboardingService = {
  getStatus: (wabaId) => api.get(`/api/v1/onboarding/${wabaId}/status`),
  submitCallback: (payload) => api.post('/api/v1/onboarding/callback', payload),
}
```

The `api` instance is created identically to `workflowService.js`: it attaches the JWT from `localStorage.smartx_auth_token` on every request and handles 401 responses by clearing the token and redirecting to `/login`.

---

## Data Models

### Onboarding Store State

```js
{
  // Identifiers captured from Meta SDK
  wabaId: '',           // string — persisted to localStorage['smartx_waba_id']
  phoneNumberId: '',    // string — in-memory only

  // Pipeline status mirroring the backend OnboardingStatus enum
  onboardingStatus: 'NOT_STARTED', // 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | <failed>

  // UI state
  isLoading: false,     // boolean
  error: null,          // string | null

  // Actions (not persisted)
  startSignup,
  storeMetaResponse,
  submitOnboardingPayload,
  fetchOnboardingStatus,
  resetError,
}
```

`onboardingStatus` is persisted to `localStorage['smartx_onboarding_status']` for optimistic routing. `wabaId` is persisted to both `localStorage['smartx_waba_id']` and `localStorage['wabaId']` (the latter for compatibility with the existing `workflowStore`).

### Backend OnboardingStatus → Frontend Pipeline Stage Mapping

The backend `OnboardingStatus` enum has granular values. The frontend maps them to three UI stages:

| Backend Status | Stage 1: Token Exchange | Stage 2: Phone Registration | Stage 3: Webhook Subscription |
|---|---|---|---|
| `INITIATED` | in-progress | pending | pending |
| `TOKEN_EXCHANGED` | completed | in-progress | pending |
| `PHONE_REGISTERED` | completed | completed | in-progress |
| `WEBHOOK_SUBSCRIBED` / `COMPLETED` | completed | completed | completed |
| `TOKEN_EXCHANGE_FAILED` | failed | pending | pending |
| `PHONE_REGISTRATION_FAILED` | completed | failed | pending |
| `WEBHOOK_SUBSCRIPTION_FAILED` | completed | completed | failed |

### Onboarding Payload (sent to backend)

```js
{
  wabaId: string,        // from Meta message event
  phoneNumberId: string, // from Meta message event
  code: string,          // from FB.login authResponse.code — never stored
  businessName: string,  // optional, omitted if not available
}
```

### Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `VITE_META_APP_ID` | Yes | — | Meta App ID for FB.init |
| `VITE_META_CONFIG_ID` | Yes | — | Embedded Signup Configuration ID |
| `VITE_META_GRAPH_API_VERSION` | No | `v21.0` | Graph API version string |
| `VITE_API_BASE_URL` | No | `''` | Backend base URL (existing) |

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Router Guard routes by onboarding status

*For any* authenticated user and any protected route path, the OnboardingGuard SHALL redirect to `/onboarding` when status is `NOT_STARTED`, to `/onboarding/status` when status is `IN_PROGRESS`, and render the outlet when status is `COMPLETED`. For any unauthenticated user, it SHALL redirect to `/login`.

**Validates: Requirements 1.1, 1.2, 1.3, 1.4**

### Property 2: Message events from non-Facebook origins are ignored

*For any* `message` event whose `origin` property is not exactly `https://www.facebook.com`, the Onboarding_Store state SHALL remain identical before and after the event is dispatched.

**Validates: Requirements 3.6, 10.5, 11.3**

### Property 3: Meta message event data is captured faithfully

*For any* valid `message` event from `https://www.facebook.com` containing a `wabaId` and `phoneNumberId`, after the event is processed the Onboarding_Store SHALL contain those exact values in its `wabaId` and `phoneNumberId` fields.

**Validates: Requirements 4.2**

### Property 4: Onboarding payload contains all required fields

*For any* combination of token code, WABA_ID, and Phone_Number_ID, the assembled Onboarding_Payload SHALL contain all three fields with the exact values provided.

**Validates: Requirements 4.3**

### Property 5: Token code is never written to browser storage

*For any* token code value processed through the login callback, after `submitOnboardingPayload` is called, neither `localStorage` nor `sessionStorage` SHALL contain that token code value under any key.

**Validates: Requirements 4.4, 11.1, 11.2**

### Property 6: JWT is included in every onboarding API request

*For any* JWT token stored in `localStorage['smartx_auth_token']`, every request made by `onboardingService` SHALL include an `Authorization: Bearer <token>` header and SHALL NOT include the token as a query parameter.

**Validates: Requirements 5.2, 11.5**

### Property 7: API errors set error state without navigation

*For any* 4xx or 5xx HTTP response from the Backend_Onboarding_API callback endpoint, the Onboarding_Store SHALL set a non-null `error` field and SHALL NOT trigger navigation away from `/onboarding`.

**Validates: Requirements 5.4**

### Property 8: fetchOnboardingStatus maps API response to store state

*For any* valid `OnboardingStatus` value returned by the Backend_Onboarding_API status endpoint, calling `fetchOnboardingStatus` SHALL update the store's `onboardingStatus` field to the corresponding frontend status value.

**Validates: Requirements 6.3**

### Property 9: isLoading is false after any action completes

*For any* action in the Onboarding_Store (`startSignup`, `storeMetaResponse`, `submitOnboardingPayload`, `fetchOnboardingStatus`), after the action resolves or rejects, the store's `isLoading` field SHALL be `false`.

**Validates: Requirements 6.5**

### Property 10: wabaId and onboardingStatus are persisted to localStorage

*For any* `wabaId` string and `onboardingStatus` value set in the Onboarding_Store, `localStorage['smartx_waba_id']` SHALL equal the `wabaId` and `localStorage['smartx_onboarding_status']` SHALL equal the `onboardingStatus`.

**Validates: Requirements 6.6**

### Property 11: wabaId is written to the legacy localStorage key on success

*For any* `wabaId` value, after `submitOnboardingPayload` succeeds, `localStorage['wabaId']` SHALL equal that `wabaId` so the existing workflow store can read it without modification.

**Validates: Requirements 8.3**

### Property 12: Error messages are displayed in the error banner

*For any* non-null `error` string in the Onboarding_Store, the OnboardingDashboard SHALL render an element containing that exact error string in a visually distinct error banner.

**Validates: Requirements 10.6**

### Property 13: Pipeline stage failure reason is displayed

*For any* `errorDetail` string returned by the Backend_Onboarding_API for a failed pipeline stage, the OnboardingStatusPage SHALL display that exact string alongside the corresponding failed stage indicator.

**Validates: Requirements 10.4**

---

## Error Handling

### Error Categories and Responses

| Error Condition | Store Behaviour | UI Behaviour |
|---|---|---|
| Meta popup cancelled (no `authResponse`) | Set `error` to cancellation message | Show cancellation banner; re-enable button |
| Meta callback status ≠ `connected` | Set `error` to auth-failed message | Show error banner |
| Backend 401 | Clear JWT; redirect to `/login` | Handled by axios interceptor |
| Backend 409 (already onboarded) | Set status to `COMPLETED`; navigate to `/flows` | Transparent to user |
| Backend 4xx (other) | Set `error` from response body | Show error banner on dashboard |
| Backend 5xx | Set `error` from response body | Show error banner on dashboard |
| Request timeout (10 s) | Set `error` to timeout message | Show error banner on dashboard |
| API error in `fetchOnboardingStatus` | Treat as `NOT_STARTED` | Router Guard redirects to `/onboarding` |
| Missing env vars (`VITE_META_APP_ID` / `VITE_META_CONFIG_ID`) | N/A | Show config error; disable button |
| `message` event from non-Facebook origin | Ignore silently | No UI change |

### Axios Instance Configuration

`onboardingService.js` creates its own `axios` instance with:
- `baseURL`: `import.meta.env.VITE_API_BASE_URL ?? ''`
- Request interceptor: attaches `Authorization: Bearer <token>` from `localStorage['smartx_auth_token']`
- Response interceptor: on 401, clears token and redirects to `/login`
- Timeout: `10000` ms (10 seconds) to satisfy Requirement 5.5

---

## Testing Strategy

### Dual Testing Approach

Unit and property-based tests are complementary. Unit tests verify concrete examples and edge cases; property-based tests verify universal invariants across a wide input space.

### Property-Based Testing

The project already has `fast-check` installed as a dev dependency (`"fast-check": "^4.7.0"`). All property tests use `fast-check` and are configured to run a minimum of 100 iterations.

Each property test is tagged with a comment in the format:
```
// Feature: meta-onboarding-dashboard, Property N: <property text>
```

**Properties to implement as property-based tests:**

| Property | Test File | fast-check Arbitraries |
|---|---|---|
| P1: Router Guard routes by status | `onboardingGuard.test.jsx` | `fc.constantFrom('NOT_STARTED', 'IN_PROGRESS', 'COMPLETED')`, `fc.webUrl()` for route paths |
| P2: Non-Facebook origins ignored | `onboardingStore.test.js` | `fc.webUrl()` filtered to exclude `https://www.facebook.com` |
| P3: Message event data captured faithfully | `onboardingStore.test.js` | `fc.string()` for wabaId and phoneNumberId |
| P4: Payload contains all required fields | `onboardingStore.test.js` | `fc.string()` for code, wabaId, phoneNumberId |
| P5: Token code never in browser storage | `onboardingStore.test.js` | `fc.string()` for token code values |
| P6: JWT in every API request | `onboardingService.test.js` | `fc.string()` for JWT values |
| P7: API errors set error state without navigation | `onboardingStore.test.js` | `fc.integer({min:400, max:599})` for status codes |
| P8: fetchOnboardingStatus maps API response | `onboardingStore.test.js` | `fc.constantFrom(...OnboardingStatus values)` |
| P9: isLoading false after any action | `onboardingStore.test.js` | `fc.constantFrom('startSignup', 'fetchOnboardingStatus', ...)` |
| P10: wabaId and status persisted to localStorage | `onboardingStore.test.js` | `fc.string()` for wabaId, `fc.constantFrom(...)` for status |
| P11: wabaId written to legacy key on success | `onboardingStore.test.js` | `fc.string()` for wabaId |
| P12: Error messages displayed in banner | `OnboardingDashboard.test.jsx` | `fc.string({minLength:1})` for error messages |
| P13: Pipeline failure reason displayed | `OnboardingStatusPage.test.jsx` | `fc.string({minLength:1})` for errorDetail |

### Unit / Example Tests

**`onboardingStore.test.js`** — example-based tests:
- Initial state shape has all required fields
- `startSignup` sets `isLoading: true` and `error: null`
- Successful callback sets status to `IN_PROGRESS`
- 401 response clears JWT and redirects
- 409 response sets status to `COMPLETED` and navigates to `/flows`
- Timeout sets error to the exact timeout message
- Non-`connected` status sets the exact auth-failed error message

**`OnboardingDashboard.test.jsx`**:
- Renders title "Connect WhatsApp Business"
- Renders "Connect with Meta" button
- Button is disabled while SDK is loading
- Shows error banner when store has error
- Shows cancellation message after cancelled popup
- Shows config error when env vars are missing

**`OnboardingStatusPage.test.jsx`**:
- Renders all three stage names
- Shows spinner for in-progress stage
- Shows green checkmark for completed stage
- Shows red error icon for failed stage
- Polls every 3 seconds (using `vi.useFakeTimers`)
- Stops polling on unmount
- Navigates to `/flows` on `COMPLETED`
- Shows Retry button on failed terminal state
- Retry navigates to `/onboarding` and resets error

**`onboardingGuard.test.jsx`**:
- Shows loading spinner while fetching status
- Does not render outlet while loading
- Redirects to `/login` when no JWT
- Redirects to `/onboarding` on API error

**`onboardingService.test.js`**:
- `getStatus` calls the correct endpoint
- `submitCallback` calls the correct endpoint with the payload
- Timeout is set to 10 seconds

### Test File Locations

All new test files follow the existing project convention:
- Unit tests: `Frontend/src/__tests__/unit/`
- Integration tests: `Frontend/src/__tests__/integration/`
