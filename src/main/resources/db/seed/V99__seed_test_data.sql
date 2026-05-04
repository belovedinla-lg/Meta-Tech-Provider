-- =============================================================
-- TEST SEED DATA  (run manually in DBeaver or psql — NOT a Flyway migration)
-- =============================================================

-- ---------------------------------------------------------------
-- 1. CUSTOMERS
-- ---------------------------------------------------------------
INSERT INTO customer (id, business_name, waba_id, phone_number_id, status)
VALUES
  ('a1000000-0000-0000-0000-000000000001', 'Acme Corp',        'WABA_ACME_001',   'PHONE_001', 'ACTIVE'),
  ('a1000000-0000-0000-0000-000000000002', 'Beta Retail Ltd',  'WABA_BETA_002',   'PHONE_002', 'ACTIVE'),
  ('a1000000-0000-0000-0000-000000000003', 'Gamma Services',   'WABA_GAMMA_003',  'PHONE_003', 'PENDING'),
  ('a1000000-0000-0000-0000-000000000004', 'Delta Logistics',  'WABA_DELTA_004',  'PHONE_004', 'FAILED')
ON CONFLICT (waba_id) DO NOTHING;

-- ---------------------------------------------------------------
-- 2. BUSINESS TOKENS  (access_token is a placeholder — real values
--    are AES-256-GCM encrypted by the application layer)
-- ---------------------------------------------------------------
INSERT INTO business_token (id, customer_id, access_token, token_type, expires_at)
VALUES
  ('b2000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001',
   'ENCRYPTED_TOKEN_ACME_PLACEHOLDER',  'Bearer', now() + interval '30 days'),
  ('b2000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002',
   'ENCRYPTED_TOKEN_BETA_PLACEHOLDER',  'Bearer', now() + interval '30 days')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- 3. ONBOARDING RECORDS
-- ---------------------------------------------------------------
INSERT INTO onboarding_record (id, customer_id, waba_id, status, retry_count, idempotency_key)
VALUES
  ('c3000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001',
   'WABA_ACME_001',  'COMPLETED', 0, 'idem-key-acme-001'),
  ('c3000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000002',
   'WABA_BETA_002',  'COMPLETED', 0, 'idem-key-beta-002'),
  ('c3000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000003',
   'WABA_GAMMA_003', 'INITIATED', 0, null),
  ('c3000000-0000-0000-0000-000000000004', 'a1000000-0000-0000-0000-000000000004',
   'WABA_DELTA_004', 'TOKEN_EXCHANGE_FAILED', 2, null)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- 4. WORKFLOWS
-- ---------------------------------------------------------------
INSERT INTO workflow (id, customer_id, waba_id, name, trigger_type, trigger_config, actions, is_active)
VALUES
  -- Acme: keyword match → send text
  ('d4000000-0000-0000-0000-000000000001',
   'a1000000-0000-0000-0000-000000000001', 'WABA_ACME_001',
   'Hello Keyword Reply', 'KEYWORD_MATCH',
   '{"keyword": "hello"}',
   '[{"type": "SEND_TEXT_MESSAGE", "message": "Hi! How can we help you today?"}]',
   true),

  -- Acme: any message → send template
  ('d4000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'WABA_ACME_001',
   'Auto-Reply Template', 'MESSAGE_RECEIVED',
   '{}',
   '[{"type": "SEND_TEMPLATE_MESSAGE", "templateName": "welcome_v1", "languageCode": "en_US"}]',
   true),

  -- Acme: inactive workflow (should never fire)
  ('d4000000-0000-0000-0000-000000000003',
   'a1000000-0000-0000-0000-000000000001', 'WABA_ACME_001',
   'Disabled Promo Flow', 'KEYWORD_MATCH',
   '{"keyword": "promo"}',
   '[{"type": "SEND_TEXT_MESSAGE", "message": "Promo is over!"}]',
   false),

  -- Beta: account status change
  ('d4000000-0000-0000-0000-000000000004',
   'a1000000-0000-0000-0000-000000000002', 'WABA_BETA_002',
   'Account Alert', 'ACCOUNT_STATUS_CHANGE',
   '{}',
   '[{"type": "SEND_TEXT_MESSAGE", "message": "Your account status has changed."}]',
   true),

  -- Beta: webhook forward
  ('d4000000-0000-0000-0000-000000000005',
   'a1000000-0000-0000-0000-000000000002', 'WABA_BETA_002',
   'Forward to CRM', 'MESSAGE_RECEIVED',
   '{}',
   '[{"type": "WEBHOOK_FORWARD", "url": "https://crm.example.com/webhook"}]',
   true)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- 5. WEBHOOK EVENTS
-- ---------------------------------------------------------------
INSERT INTO webhook_event (id, customer_id, event_type, waba_id, phone_number_id, payload, processing_status, routing_destination, processed_at)
VALUES
  ('e5000000-0000-0000-0000-000000000001',
   'a1000000-0000-0000-0000-000000000001', 'messages', 'WABA_ACME_001', 'PHONE_001',
   '{"entry":[{"changes":[{"value":{"messages":[{"from":"1234567890","text":{"body":"hello"}}]}}]}]}',
   'PROCESSED', 'FLOW_ENGINE', now() - interval '1 hour'),

  ('e5000000-0000-0000-0000-000000000002',
   'a1000000-0000-0000-0000-000000000001', 'message_status', 'WABA_ACME_001', 'PHONE_001',
   '{"entry":[{"changes":[{"value":{"statuses":[{"id":"msg_001","status":"delivered"}]}}]}]}',
   'PROCESSED', 'LOGGING', now() - interval '30 minutes'),

  ('e5000000-0000-0000-0000-000000000003',
   'a1000000-0000-0000-0000-000000000002', 'messages', 'WABA_BETA_002', 'PHONE_002',
   '{"entry":[{"changes":[{"value":{"messages":[{"from":"9876543210","text":{"body":"order status"}}]}}]}]}',
   'FAILED', 'FLOW_ENGINE', now() - interval '2 hours'),

  ('e5000000-0000-0000-0000-000000000004',
   null, 'messages', 'WABA_UNKNOWN_999', null,
   '{"entry":[{"changes":[{"value":{"messages":[{"from":"0000000000","text":{"body":"spam"}}]}}]}]}',
   'PARSE_FAILED', null, null)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- 6. ONBOARDING EVENT LOGS
-- ---------------------------------------------------------------
INSERT INTO onboarding_event_log (id, waba_id, event_type, outcome, error_detail)
VALUES
  ('f6000000-0000-0000-0000-000000000001', 'WABA_ACME_001',  'TOKEN_EXCHANGE',    'SUCCESS', null),
  ('f6000000-0000-0000-0000-000000000002', 'WABA_ACME_001',  'PHONE_REGISTRATION','SUCCESS', null),
  ('f6000000-0000-0000-0000-000000000003', 'WABA_ACME_001',  'WEBHOOK_SUBSCRIBE', 'SUCCESS', null),
  ('f6000000-0000-0000-0000-000000000004', 'WABA_BETA_002',  'TOKEN_EXCHANGE',    'SUCCESS', null),
  ('f6000000-0000-0000-0000-000000000005', 'WABA_BETA_002',  'PHONE_REGISTRATION','SUCCESS', null),
  ('f6000000-0000-0000-0000-000000000006', 'WABA_BETA_002',  'WEBHOOK_SUBSCRIBE', 'SUCCESS', null),
  ('f6000000-0000-0000-0000-000000000007', 'WABA_DELTA_004', 'TOKEN_EXCHANGE',    'FAILURE', 'Token expired or invalid'),
  ('f6000000-0000-0000-0000-000000000008', 'WABA_DELTA_004', 'TOKEN_EXCHANGE',    'FAILURE', 'Token expired or invalid'),
  ('f6000000-0000-0000-0000-000000000009', 'WABA_GAMMA_003', 'TOKEN_EXCHANGE',    'FAILURE', 'Upstream Meta API timeout')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------
-- 7. IDEMPOTENCY RECORDS
-- ---------------------------------------------------------------
INSERT INTO idempotency_record (id, idempotency_key, response_body, expires_at)
VALUES
  ('99000000-0000-0000-0000-000000000001',
   'idem-key-acme-001',
   '{"wabaId":"WABA_ACME_001","status":"COMPLETED","message":"Onboarding completed successfully"}',
   now() + interval '24 hours'),
  ('99000000-0000-0000-0000-000000000002',
   'idem-key-beta-002',
   '{"wabaId":"WABA_BETA_002","status":"COMPLETED","message":"Onboarding completed successfully"}',
   now() + interval '24 hours')
ON CONFLICT DO NOTHING;
