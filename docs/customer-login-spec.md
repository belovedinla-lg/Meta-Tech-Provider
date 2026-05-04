# Customer Self-Service Login — Build Spec

## Goal
Customers who completed embedded signup can log into the platform with their own credentials, see only their own WABA's flows / templates / inbox, and (Phase 3) invite agents to their WABA. Platform admin invites the customer (no auto-creation).

## Out of scope (v1)
SSO via Google/Microsoft, billing/plan management, cross-WABA customer accounts (one human owning multiple WABAs), self-service WABA recovery.

## High-level architecture
- New **User** entity stores credentials, role, optional `wabaId` and `customerId`.
- JWT supports `wabaId` claim already; `WabaAuthorizationService` enforces scope on backend (no change).
- `AppProperties.security.adminUsername/Password` stays for the platform admin (single env-configured account); customers go in the new User table.
- Email transport: **SendGrid free tier (100/day)** for v1.

## Locked decisions

| # | Decision | Answer |
|---|---|---|
| 1 | Auth method | Username/password v1 |
| 2 | Team model | Multi-user per WABA (`WABA_OWNER` + `WABA_AGENT`) |
| 3 | First-user creation | **Admin manually invites from `/admin/customers` page** |
| 4 | Email source | Pre-fill admin invite form with FB email if captured (`/me?fields=email`); admin can edit |
| 5 | First-login flow | One-time set-password link via email |
| 6 | Password rules | min 8 chars; no other rules v1 |
| 7 | Password reset | Self-serve "Forgot password" → email link |
| 8 | Session | 24h JWT, refresh token 7d (or v1 simpler: 24h-only, no refresh — pick at implementation time) |
| 9 | UI scope | Customer sees only their `/flows`, `/templates` (Phase 2), `/inbox` (Phase 3); no `/admin/*`. Admin sees everything plus impersonate (v1.5). |
| 10 | Admin impersonation | v1.5 — banner shows "Viewing as <customer>" |
| 11 | Email transport | SendGrid free tier |

## Data model

```
user
  id              UUID PK
  email           TEXT UNIQUE NOT NULL
  password_hash   TEXT NULLABLE      (NULL until first-login link consumed; bcrypt)
  display_name    TEXT NULLABLE
  role            ENUM (PLATFORM_ADMIN, WABA_OWNER, WABA_AGENT)
  waba_id         TEXT NULLABLE      (NULL for PLATFORM_ADMIN)
  customer_id     UUID NULLABLE FK→customer
  is_active       BOOLEAN DEFAULT true
  email_verified  BOOLEAN DEFAULT false
  created_at, updated_at

password_reset_token
  id              UUID PK
  user_id         UUID FK→user
  token_hash      TEXT               (SHA-256 of token; raw token only emailed)
  expires_at      TIMESTAMP
  used_at         TIMESTAMP NULLABLE
  type            ENUM (FIRST_LOGIN, PASSWORD_RESET)
```

Capture FB email during embedded signup pipeline and store on `customer` (new column `fb_email TEXT NULLABLE`) so admin invite UI can pre-fill it.

## Backend endpoints

```
POST   /api/v1/auth/login                    { email, password }                # public
POST   /api/v1/auth/forgot-password          { email }                          # public, rate-limited
POST   /api/v1/auth/reset-password           { token, newPassword }             # public
POST   /api/v1/auth/set-initial-password     { token, password, displayName }   # public
POST   /api/v1/auth/refresh                  { refreshToken }                   # public (if refresh added)
POST   /api/v1/auth/logout                   {}                                 # auth
GET    /api/v1/auth/me                                                          # auth — returns role, wabaId, etc.
POST   /api/v1/admin/customers/{wabaId}/invite-owner   { email }                # admin only
```

`POST /invite-owner` creates a `User` row (role=WABA_OWNER, password_hash=NULL, email_verified=false) plus a `password_reset_token` (type=FIRST_LOGIN, 24h expiry), and emails the link.

## JWT claims
```json
{
  "sub": "<userId>",
  "email": "...",
  "roles": ["WABA_OWNER"],
  "wabaId": "<their WABA>",
  "exp": ...
}
```

## Frontend

| Route | Who | What |
|---|---|---|
| `/login` | public | Email + password; redirects by role |
| `/forgot-password` | public | Email entry; success message |
| `/reset-password?token=...` | public | New password entry |
| `/onboarding/set-password?token=...` | public | First-login: set password + display name |
| `/admin/customers` | admin | Existing list + new **"Invite owner"** button per row that opens a modal (pre-filled with `fb_email`) |
| `/flows` | owner/agent | Existing; scoped by `wabaId` claim already |
| `/admin/*` | admin only | Hidden in customer UI by role check on JWT claim |

Existing `LoginRedirect.jsx` evolves into a generic email/password form. Role-based routing post-login:
- `PLATFORM_ADMIN` → `/admin/customers`
- `WABA_OWNER` / `WABA_AGENT` → `/flows`

`/me` is called on app load to populate user context (email, role, wabaId).

## Embedded signup hook (small change)
At end of `OnboardingService.executeOnboardingPipeline`:
1. Call Graph API `/me?fields=email,name` with the customer's token
2. Save `email` to `customer.fb_email`
3. **Do NOT auto-create User** — admin invitation is required (per decision #3)

Pipeline still completes if `/me` fails — `fb_email` stays null and admin enters it manually.

## Phasing

**Phase 1 (~4 days)**
User entity + bcrypt + login/me endpoints + admin invite endpoint + invite button on `/admin/customers` + SendGrid integration + first-login set-password page + frontend login routing by role + UI gating for non-admin (hide `/admin/*`).

**Phase 2 (~2 days)**
Forgot-password / reset-password flow end-to-end. `/me` endpoint returns full user profile incl. display name editing.

**Phase 3 (~3 days)**
Agent invitation flow: WABA_OWNER invites by email → invite link → agent accepts → gets WABA_AGENT role for that WABA. Required before chat inbox can ship.

**v1.5 (deferred)**
Admin impersonation banner. Refresh tokens. Magic link login (no password).

## Risks
- **Email deliverability** — first-login link landing in spam = locked-out customer. Use SendGrid + verified sender domain. Also surface "didn't receive email?" link in `/login` that re-triggers from `/admin/customers` invite.
- **Email collision across WABAs** — if same person owns two WABAs and admin tries to invite the same email twice, second invite fails on UNIQUE constraint. v1: surface a clear error to admin; resolve later with bridge table if it becomes common.
- **Login form ambiguity** — same `/login` for admin and customers. UX-wise no need to distinguish; role-routing handles it post-login.
- **Phase 1 has no forgot-password** — customer who fumbles first-login link needs admin to re-issue. Acceptable v1; ship Phase 2 within a week.
- **`fb_email` may be missing or stale** — Facebook accounts can hide email, or the email differs from what the business actually checks. Admin invite form must let admin override.

## Dependencies on other features
- **Admin customer list** (Feature 1) — already shipped; this feature extends it with the Invite button.
- **Chat inbox** (Feature 3) depends on Phase 3 of this (agent invitations) so multiple agents can use the inbox.
