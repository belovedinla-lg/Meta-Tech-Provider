import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import UserMenu from '../components/UserMenu'

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

/** Code block with a copy-to-clipboard button. */
function CodeBlock({ children, language = 'bash' }) {
  const [copied, setCopied] = useState(false)
  const text = typeof children === 'string' ? children : ''

  function copy() {
    navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <div className="relative group">
      <pre className="bg-gray-900 text-gray-100 rounded-md p-4 overflow-x-auto text-[12px] font-mono leading-relaxed">
        <code className={`language-${language}`}>{children}</code>
      </pre>
      <button
        onClick={copy}
        className="absolute top-2 right-2 px-2 py-1 text-[10px] uppercase font-semibold rounded bg-gray-700 text-gray-200 hover:bg-gray-600 opacity-0 group-hover:opacity-100 transition-opacity"
      >
        {copied ? 'Copied' : 'Copy'}
      </button>
    </div>
  )
}

function MethodBadge({ method }) {
  const styles = {
    GET:    'bg-blue-100 text-blue-800',
    POST:   'bg-green-100 text-green-800',
    PUT:    'bg-yellow-100 text-yellow-800',
    DELETE: 'bg-red-100 text-red-800',
  }
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold font-mono ${styles[method] ?? 'bg-gray-100 text-gray-700'}`}>
      {method}
    </span>
  )
}

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-20 mb-10">
      <h2 className="text-xl font-bold text-gray-900 mb-3 pb-1 border-b border-gray-200">{title}</h2>
      {children}
    </section>
  )
}

export default function ApiDocsPage() {
  const wabaId = useMemo(
    () => decodeJwt(localStorage.getItem('smartx_auth_token'))?.wabaId,
    []
  )
  const apiBase = 'https://webhooks.armfy.in'
  const sampleWaba = wabaId ?? '<your-waba-id>'

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">API Documentation</h1>
        </div>
        <UserMenu />
      </header>

      <div className="max-w-7xl mx-auto px-6 py-6 flex gap-8">
        {/* Sidebar TOC */}
        <aside className="hidden lg:block w-56 flex-shrink-0">
          <nav className="sticky top-20 text-sm space-y-1">
            <p className="text-[10px] uppercase font-semibold text-gray-400 mb-2">Contents</p>
            {[
              ['quick-start', 'Quick start'],
              ['authentication', 'Authentication'],
              ['conventions', 'Conventions'],
              ['send-text', 'POST /messages/text'],
              ['send-template', 'POST /messages/template'],
              ['send-media', 'POST /messages/media'],
              ['send-media-url', 'POST /messages/media-url'],
              ['idempotency', 'Idempotency'],
              ['response-format', 'Response format'],
              ['errors', 'Errors'],
              ['phone-format', 'Phone numbers'],
              ['template-vars', 'Template variables'],
              ['rate-limits', 'Rate limits'],
              ['coming-soon', 'Coming soon'],
            ].map(([id, label]) => (
              <a key={id} href={`#${id}`} className="block px-2 py-1 rounded text-gray-600 hover:text-purple-700 hover:bg-purple-50">
                {label}
              </a>
            ))}
          </nav>
        </aside>

        {/* Main content */}
        <main className="flex-1 max-w-3xl">
          <p className="text-sm text-gray-600 mb-6">
            REST API for external systems (PrismOS, finance, SMMS, …) to send WhatsApp messages
            on behalf of a WABA. Authenticate with an API key, send to any phone number, get
            back a WhatsApp message id you can correlate with delivery webhooks.
          </p>

          <Section id="quick-start" title="Quick start">
            <ol className="list-decimal pl-5 space-y-2 text-sm text-gray-700 mb-3">
              <li>Open the <Link to="/api-keys" className="text-purple-600 hover:underline">API Keys page</Link> and click <strong>Generate</strong>.</li>
              <li>Copy the token (shown once, format: <code className="bg-gray-100 px-1 rounded text-xs">wsk_…</code>).</li>
              <li>Have an <strong>APPROVED</strong> template ready (see <Link to="/templates" className="text-purple-600 hover:underline">Templates</Link>).</li>
              <li>Send your first message:</li>
            </ol>
            <CodeBlock>{`curl -X POST ${apiBase}/api/v2/messages/template \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "wabaId": "${sampleWaba}",
    "to": "919885296195",
    "templateName": "order_dispatched",
    "languageCode": "en_US",
    "variables": ["John", "12345", "Tomorrow"]
  }'`}</CodeBlock>
          </Section>

          <Section id="authentication" title="Authentication">
            <p className="text-sm text-gray-700 mb-3">
              Every request must carry a bearer token in the <code className="bg-gray-100 px-1 rounded text-xs">Authorization</code> header:
            </p>
            <CodeBlock>{`Authorization: Bearer wsk_a1b2c3d4ABcDefGhij...`}</CodeBlock>
            <ul className="list-disc pl-5 mt-3 space-y-1 text-sm text-gray-700">
              <li>API keys are scoped to <strong>one WABA</strong>. The <code className="bg-gray-100 px-1 rounded text-xs">wabaId</code> in your request body must match the key's WABA, or the request returns 403.</li>
              <li>Keys are SHA-256 hashed at rest. The full token is shown <strong>only once</strong> at creation — store it in your secret manager.</li>
              <li>Revoke compromised keys instantly from the API Keys page. Active integrations break the moment you click Revoke.</li>
            </ul>
          </Section>

          <Section id="conventions" title="Conventions">
            <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
              <li><strong>Base URL</strong>: <code className="bg-gray-100 px-1 rounded text-xs">{apiBase}</code></li>
              <li><strong>Request body</strong>: JSON. <code className="bg-gray-100 px-1 rounded text-xs">Content-Type: application/json</code></li>
              <li><strong>Phone numbers</strong>: digits only with country code (e.g. <code className="bg-gray-100 px-1 rounded text-xs">919885296195</code>). The API strips <code className="bg-gray-100 px-1 rounded text-xs">+</code> and dashes for you.</li>
              <li><strong>Timestamps</strong>: ISO-8601 UTC.</li>
              <li><strong>HTTP status</strong>: <code className="bg-gray-100 px-1 rounded text-xs">201</code> on send, <code className="bg-gray-100 px-1 rounded text-xs">4xx</code> on caller error, <code className="bg-gray-100 px-1 rounded text-xs">5xx</code> on Meta or platform fault.</li>
            </ul>
          </Section>

          <Section id="send-text" title={<span><MethodBadge method="POST" /> /api/v2/messages/text</span>}>
            <p className="text-sm text-gray-700 mb-3">
              Free-form text reply. Subject to WhatsApp's <strong>24-hour customer service window</strong> — Meta will reject if the recipient hasn't messaged your business in the last 24h. Use a template for cold sends.
            </p>

            <h3 className="text-sm font-semibold text-gray-800 mb-2">Body</h3>
            <table className="w-full text-xs border border-gray-200 rounded-md mb-3">
              <thead className="bg-gray-50"><tr>
                <th className="text-left px-2 py-1.5 font-semibold">Field</th>
                <th className="text-left px-2 py-1.5 font-semibold">Type</th>
                <th className="text-left px-2 py-1.5 font-semibold">Required</th>
                <th className="text-left px-2 py-1.5 font-semibold">Description</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                <tr><td className="px-2 py-1.5 font-mono">wabaId</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Your WhatsApp Business Account ID.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">to</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Recipient phone, digits only with country code.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">text</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Message body. Up to 4096 chars.</td></tr>
              </tbody>
            </table>

            <h3 className="text-sm font-semibold text-gray-800 mb-2 mt-4">Example</h3>
            <CodeBlock>{`curl -X POST ${apiBase}/api/v2/messages/text \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "wabaId": "${sampleWaba}",
    "to": "919885296195",
    "text": "Quick update: invoice #12345 is ready for review."
  }'`}</CodeBlock>
          </Section>

          <Section id="send-template" title={<span><MethodBadge method="POST" /> /api/v2/messages/template</span>}>
            <p className="text-sm text-gray-700 mb-3">
              Send an <strong>APPROVED</strong> template. Exempt from the 24h window — this is the right path for reminders, alerts, and notifications initiated by your other systems.
            </p>

            <h3 className="text-sm font-semibold text-gray-800 mb-2">Body</h3>
            <table className="w-full text-xs border border-gray-200 rounded-md mb-3">
              <thead className="bg-gray-50"><tr>
                <th className="text-left px-2 py-1.5 font-semibold">Field</th>
                <th className="text-left px-2 py-1.5 font-semibold">Type</th>
                <th className="text-left px-2 py-1.5 font-semibold">Required</th>
                <th className="text-left px-2 py-1.5 font-semibold">Description</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                <tr><td className="px-2 py-1.5 font-mono">wabaId</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Your WABA ID.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">to</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Recipient phone.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">templateName</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Name of the template (must be APPROVED).</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">languageCode</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Language tag, e.g. <code className="bg-gray-100 px-1 rounded">en_US</code>.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">variables</td><td className="px-2 py-1.5 text-gray-600">string[]</td><td className="px-2 py-1.5">No</td><td className="px-2 py-1.5 text-gray-600">Values for <code className="bg-gray-100 px-1 rounded">{`{{1}}, {{2}}…`}</code> in body order.</td></tr>
              </tbody>
            </table>

            <h3 className="text-sm font-semibold text-gray-800 mb-2 mt-4">Example</h3>
            <CodeBlock>{`curl -X POST ${apiBase}/api/v2/messages/template \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "wabaId": "${sampleWaba}",
    "to": "919885296195",
    "templateName": "order_dispatched",
    "languageCode": "en_US",
    "variables": ["John", "12345", "Tomorrow"]
  }'`}</CodeBlock>

            <p className="text-xs text-gray-500 mt-3">
              Template body in this example: <code className="bg-gray-100 px-1 rounded">{`Hi {{1}}, your order #{{2}} has been dispatched. Estimated delivery: {{3}}.`}</code>
            </p>
          </Section>

          <Section id="send-media" title={<span><MethodBadge method="POST" /> /api/v2/messages/media</span>}>
            <p className="text-sm text-gray-700 mb-3">
              Send an image, video, audio, or document. Multipart upload — bytes are uploaded to
              Meta first, then sent by id. This guarantees in-order delivery (URL-based fetches
              are slower and can arrive out of order). Subject to the 24h window same as text.
            </p>

            <h3 className="text-sm font-semibold text-gray-800 mb-2">Form fields</h3>
            <table className="w-full text-xs border border-gray-200 rounded-md mb-3">
              <thead className="bg-gray-50"><tr>
                <th className="text-left px-2 py-1.5 font-semibold">Field</th>
                <th className="text-left px-2 py-1.5 font-semibold">Type</th>
                <th className="text-left px-2 py-1.5 font-semibold">Required</th>
                <th className="text-left px-2 py-1.5 font-semibold">Description</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                <tr><td className="px-2 py-1.5 font-mono">wabaId</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Your WABA ID (form field, not file).</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">to</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Recipient phone, digits only.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">file</td><td className="px-2 py-1.5 text-gray-600">file</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">The media file. Type inferred from MIME.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">caption</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">No</td><td className="px-2 py-1.5 text-gray-600">Optional caption (audio ignores).</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">type</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">No</td><td className="px-2 py-1.5 text-gray-600">Override: <code className="bg-gray-100 px-1 rounded">image</code>, <code className="bg-gray-100 px-1 rounded">video</code>, <code className="bg-gray-100 px-1 rounded">audio</code>, or <code className="bg-gray-100 px-1 rounded">document</code>.</td></tr>
              </tbody>
            </table>

            <h3 className="text-sm font-semibold text-gray-800 mb-2 mt-4">Example</h3>
            <CodeBlock>{`curl -X POST ${apiBase}/api/v2/messages/media \\
  -H "Authorization: Bearer wsk_..." \\
  -F "wabaId=${sampleWaba}" \\
  -F "to=919885296195" \\
  -F "file=@/path/to/invoice.pdf" \\
  -F "caption=Your invoice for May"`}</CodeBlock>

            <h3 className="text-sm font-semibold text-gray-800 mb-2 mt-4">Size + format limits</h3>
            <ul className="list-disc pl-5 space-y-1 text-xs text-gray-700">
              <li><strong>Image</strong>: JPEG, PNG. Max 5 MB.</li>
              <li><strong>Video</strong>: MP4, 3GPP. Max 16 MB. Single audio stream + H.264.</li>
              <li><strong>Audio</strong>: AAC, AMR, MP3, MP4, OGG. Max 16 MB.</li>
              <li><strong>Document</strong>: PDF, DOCX, XLSX, PPTX, TXT, etc. Max 100 MB.</li>
            </ul>
          </Section>

          <Section id="send-media-url" title={<span><MethodBadge method="POST" /> /api/v2/messages/media-url</span>}>
            <p className="text-sm text-gray-700 mb-3">
              JSON alternative when your file is already hosted publicly (S3, CDN, your own
              server). We download it, re-upload to Meta, then send by id — keeps delivery in
              order. If we can't fetch the URL we fall back to letting Meta fetch it directly.
            </p>

            <h3 className="text-sm font-semibold text-gray-800 mb-2">Body</h3>
            <table className="w-full text-xs border border-gray-200 rounded-md mb-3">
              <thead className="bg-gray-50"><tr>
                <th className="text-left px-2 py-1.5 font-semibold">Field</th>
                <th className="text-left px-2 py-1.5 font-semibold">Type</th>
                <th className="text-left px-2 py-1.5 font-semibold">Required</th>
                <th className="text-left px-2 py-1.5 font-semibold">Description</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                <tr><td className="px-2 py-1.5 font-mono">wabaId</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Your WABA ID.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">to</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Recipient phone.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">mediaUrl</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">Yes</td><td className="px-2 py-1.5 text-gray-600">Publicly fetchable HTTPS URL.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">type</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">No</td><td className="px-2 py-1.5 text-gray-600">Override; otherwise inferred from URL extension. Allowed: <code className="bg-gray-100 px-1 rounded">image</code>, <code className="bg-gray-100 px-1 rounded">video</code>, <code className="bg-gray-100 px-1 rounded">audio</code>, <code className="bg-gray-100 px-1 rounded">document</code>.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">caption</td><td className="px-2 py-1.5 text-gray-600">string</td><td className="px-2 py-1.5">No</td><td className="px-2 py-1.5 text-gray-600">Optional caption (audio ignores).</td></tr>
              </tbody>
            </table>

            <h3 className="text-sm font-semibold text-gray-800 mb-2 mt-4">Example</h3>
            <CodeBlock>{`curl -X POST ${apiBase}/api/v2/messages/media-url \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Content-Type: application/json" \\
  -d '{
    "wabaId": "${sampleWaba}",
    "to": "919885296195",
    "mediaUrl": "https://cdn.example.com/invoices/INV-12345.pdf",
    "caption": "Your invoice for May"
  }'`}</CodeBlock>

            <p className="text-xs text-gray-500 mt-3">
              Note: <code className="bg-gray-100 px-1 rounded">mediaUrl</code> must be reachable from our server. URLs behind auth or VPN won't work; use the multipart endpoint above for those.
            </p>
          </Section>

          <Section id="idempotency" title="Idempotency">
            <p className="text-sm text-gray-700 mb-3">
              Add an <code className="bg-gray-100 px-1 rounded text-xs">Idempotency-Key</code> header to any send endpoint
              and the platform will dedupe retries within 24 hours. Same key → cached response. The message goes
              to Meta exactly once even if your network or job queue redrives the call.
            </p>
            <CodeBlock>{`curl -X POST ${apiBase}/api/v2/messages/template \\
  -H "Authorization: Bearer wsk_..." \\
  -H "Idempotency-Key: a3f8c2e0-...-9b7a" \\
  -H "Content-Type: application/json" \\
  -d '{ ... }'`}</CodeBlock>
            <ul className="list-disc pl-5 mt-3 space-y-1 text-sm text-gray-700">
              <li><strong>Recommended</strong>: use a UUID per logical send (e.g. one per invoice, reminder, notification).</li>
              <li>Cached responses expire after <strong>24 hours</strong>.</li>
              <li>Only successful (2xx) responses are cached. Errors aren't, so you can retry after fixing the underlying problem.</li>
              <li>Clients <strong>must</strong> generate unique keys per logical request — don't recycle.</li>
            </ul>
          </Section>

          <Section id="response-format" title="Response format">
            <p className="text-sm text-gray-700 mb-3">All send endpoints return a uniform envelope:</p>
            <CodeBlock language="json">{`{
  "id": "01987abc-1234-...",
  "waMessageId": "wamid.HBgMOTE5...",
  "status": "SENT",
  "to": "919885296195",
  "type": "TEMPLATE",
  "createdAt": "2026-05-04T11:23:45Z"
}`}</CodeBlock>
            <ul className="list-disc pl-5 mt-3 space-y-1 text-sm text-gray-700">
              <li><code className="bg-gray-100 px-1 rounded text-xs">id</code>: our internal Message UUID. Useful for cross-referencing with the inbox.</li>
              <li><code className="bg-gray-100 px-1 rounded text-xs">waMessageId</code>: WhatsApp's message id (<code className="bg-gray-100 px-1 rounded text-xs">wamid.…</code>). This is what shows up on delivery-status webhooks.</li>
              <li><code className="bg-gray-100 px-1 rounded text-xs">status</code>: <code className="bg-gray-100 px-1 rounded text-xs">SENT</code> means handed to Meta. Final delivery is async.</li>
            </ul>
          </Section>

          <Section id="errors" title="Errors">
            <p className="text-sm text-gray-700 mb-3">Errors return a JSON body with at least <code className="bg-gray-100 px-1 rounded text-xs">message</code>:</p>
            <CodeBlock language="json">{`{ "error": "Forbidden", "message": "Access denied for wabaId 12345..." }`}</CodeBlock>
            <table className="w-full text-xs border border-gray-200 rounded-md mt-3">
              <thead className="bg-gray-50"><tr>
                <th className="text-left px-2 py-1.5 font-semibold">Status</th>
                <th className="text-left px-2 py-1.5 font-semibold">When</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                <tr><td className="px-2 py-1.5 font-mono">401</td><td className="px-2 py-1.5">Missing/invalid/revoked API key.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">403</td><td className="px-2 py-1.5">API key does not own the requested wabaId.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">404</td><td className="px-2 py-1.5">Customer or template not found.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">412</td><td className="px-2 py-1.5">Customer's Meta access token is missing — re-onboard.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">422</td><td className="px-2 py-1.5">Template not APPROVED, or text outside 24h window.</td></tr>
                <tr><td className="px-2 py-1.5 font-mono">502</td><td className="px-2 py-1.5">Meta rejected the call (e.g. billing currency not configured).</td></tr>
              </tbody>
            </table>
          </Section>

          <Section id="phone-format" title="Phone numbers">
            <p className="text-sm text-gray-700">
              Pass digits only with country code. The API strips <code className="bg-gray-100 px-1 rounded text-xs">+</code>, spaces, and dashes for you, but malformed input still reaches Meta and may fail. Examples:
            </p>
            <ul className="list-disc pl-5 mt-2 space-y-1 text-sm text-gray-700">
              <li><code className="bg-gray-100 px-1 rounded text-xs">919885296195</code> — India</li>
              <li><code className="bg-gray-100 px-1 rounded text-xs">14155551234</code> — US</li>
              <li><code className="bg-gray-100 px-1 rounded text-xs">447700900123</code> — UK</li>
            </ul>
          </Section>

          <Section id="template-vars" title="Template variables">
            <p className="text-sm text-gray-700 mb-2">
              Templates use positional placeholders like <code className="bg-gray-100 px-1 rounded text-xs">{`{{1}}`}</code>, <code className="bg-gray-100 px-1 rounded text-xs">{`{{2}}`}</code> in the body. The <code className="bg-gray-100 px-1 rounded text-xs">variables</code> array fills them in order:
            </p>
            <CodeBlock language="json">{`Template body:  "Hi {{1}}, your invoice #{{2}} is due on {{3}}."
Send variables: ["Acme Corp", "INV-2026-0042", "May 15"]
Delivered:      "Hi Acme Corp, your invoice #INV-2026-0042 is due on May 15."`}</CodeBlock>
            <ul className="list-disc pl-5 mt-3 space-y-1 text-sm text-gray-700">
              <li>Variable count must match the template's placeholders.</li>
              <li>Empty strings are allowed; <code className="bg-gray-100 px-1 rounded text-xs">null</code> is converted to empty.</li>
              <li>Header / button variables aren't yet supported in v2 — body only.</li>
            </ul>
          </Section>

          <Section id="rate-limits" title="Rate limits">
            <p className="text-sm text-gray-700">
              No platform-side rate limit yet. Meta enforces its own per-WABA tier limits (~250 msg/sec at standard tier). If you exceed them, expect 502s with Meta's rate-limit error in the message field.
            </p>
          </Section>

          <Section id="coming-soon" title="Coming soon">
            <ul className="list-disc pl-5 space-y-1 text-sm text-gray-700">
              <li><strong>Outbound webhooks</strong> — get notified at your URL when a sent message is delivered, read, or fails.</li>
              <li><strong>Inbound message forwarding</strong> — receive customer replies at your URL.</li>
              <li><strong>Per-key rate limits + activity log</strong>.</li>
            </ul>
          </Section>

          <div className="mt-12 mb-6 text-center text-xs text-gray-400">
            Found a gap or bug in these docs? Tell us — this page is editable in <code className="bg-gray-100 px-1 rounded">ApiDocsPage.jsx</code>.
          </div>
        </main>
      </div>
    </div>
  )
}
