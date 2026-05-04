# Chat Inbox v1 — Build Spec

## Goals
Agents (humans) using the platform can view, claim, and reply to WhatsApp conversations for their WABA in real time. Bots and humans coexist with explicit ownership transfer.

## Out of scope (v1)
Voice/video, group chats, message reactions UI, mobile app, offline support, agent presence indicators (Phase 3+).

## Data model

| Entity | Key fields |
|---|---|
| **Conversation** | `id, waba_id, contact_phone, contact_name, assigned_agent_id (null), status (OPEN/CLOSED), bot_handling (bool), last_message_at, last_inbound_at, created_at, updated_at` |
| **Message** | `id, conversation_id, direction (INBOUND/OUTBOUND/BOT_OUTBOUND), type (TEXT/IMAGE/...), content (jsonb), wa_message_id, status (SENT/DELIVERED/READ/FAILED), sender_user_id (null for inbound), search_vector (tsvector, generated), error_detail, created_at` |
| **Template** | `id, waba_id, meta_template_id, name, category (MARKETING/UTILITY/AUTH), language, components (jsonb), status (DRAFT/PENDING/APPROVED/REJECTED), created_at, updated_at` |
| **Attachment** | `id, message_id, mime_type, size_bytes, storage_url (local v1 → S3/Azure later), meta_media_id, downloaded_at` |

`Message.search_vector` is a Postgres GENERATED column over `content->>'text'`, with a GIN index.

## API endpoints

**Conversations:** list, detail, messages (cursor-paginated), send reply, claim, release, take-over, search (`?q=`)
**Templates:** list, create (POST + Meta submit), edit (PUT — re-submits), delete, sync (`POST /sync` — pulls Meta status updates)
**Webhook (existing):** `WebhookHandlerService` extended to persist Message + Conversation, run flow engine ONLY if `bot_handling=true`, then publish to WebSocket.

## Real-time — WebSocket (STOMP)
- Endpoint: `/ws` with JWT auth
- Topics:
  - `/topic/waba/{wabaId}/conversations` — new conversation, claim, take-over, status changes
  - `/topic/conversation/{id}/messages` — new messages + status callbacks
- Browser subscribes only to topics for the WABA tied to the user's JWT (server-side filter)

## 24-hour window enforcement
- `Conversation.last_inbound_at` updated on every inbound message
- Composer client-side: `now - last_inbound_at < 24h` → text input enabled; else only template picker
- Server-side guard in `POST /conversations/{id}/messages`: rejects free-form text outside window with 422 error
- UI banner shows time remaining in window

## Bot ↔ human handoff
- `Conversation.bot_handling` boolean
- Setting `assigned_agent_id` → automatically sets `bot_handling = false`
- Agent clicks "Release" → `assigned_agent_id = null`, `bot_handling = true`
- Agent clicks "Take over" → updates `assigned_agent_id` to self, kicks WebSocket event so previous owner sees the transfer

## Multi-agent ownership
- First "Claim" wins (DB row `UPDATE ... WHERE assigned_agent_id IS NULL`)
- Other agents see "Owned by X" with **Take over** button
- Take-over is allowed always (no permission tier in v1)

## Frontend
- **`/inbox`** — three-pane: conversation list (sidebar) | thread | contact panel
- **`/templates`** — template list + create + edit
- Composer: text + template picker + (Phase 2) media upload
- ClaimBanner shown for unclaimed/owned-by-other conversations
- WindowBanner shown when 24h window approaches/expires

## Phasing

**Phase 1 (v1, ~2 weeks)**
Text-only messaging, claim/release, basic search by message body, conversation list with filters (open/closed, assigned to me/all/unassigned), WebSocket push for new messages + status updates.

**Phase 2 (~1 week)**
Media (images, docs) inbound + outbound, template CRUD with Meta sync, attachment storage.

**Phase 3 (~1 week)**
Typing indicators, agent presence, customer notes/tags, advanced filters, audio cue + browser notifications.

## Locked decisions

| # | Decision | Answer |
|---|---|---|
| 1 | Conversation closure | Manual only |
| 2 | Idle timeout | None in v1; ownership is take-over-able by others |
| 3 | Notifications | In-app badge + page-title pulse |
| 4 | Unassigned routing | Sits until someone claims |
| 5 | Template variable UX | Separate field per `{{n}}` placeholder |

## Dependencies on other features
- **Customer self-service login** must ship before this — agents need accounts and per-WABA scoping. Otherwise inbox would show all WABAs to admin (not what we want).
- **Admin customer list** is independent, can ship in parallel.

## Risks
- **24h window enforcement bug** — silent send-failure if backend guard fails. Add integration test.
- **WebSocket disconnect handling** — browser reconnects, must catch up missed events. Use `last-event-id` pattern.
- **Meta media URL expiry** — incoming media URL valid ~5 min. Background job downloads immediately on webhook receipt, before agent opens the message.
- **Template approval lag** — Meta can take hours to approve. UI must show pending state and notify on status change.
