import { useState, useEffect } from 'react'
import useWorkflowStore from '../store/workflowStore'
import ApiRequestTester from './ApiRequestTester'
import { templateService } from '../services/templateService'

// ─── Field definitions per node type ─────────────────────────────────────────
const FIELD_CONFIGS = {
  webhookTrigger: [
    { key: 'triggerType', label: 'Trigger Type', type: 'select', options: ['KEYWORD_MATCH', 'MESSAGE_RECEIVED', 'ACCOUNT_STATUS_CHANGE'] },
    { key: 'keyword', label: 'Keyword (KEYWORD_MATCH only)', type: 'text', placeholder: 'e.g. hello' },
  ],
  textMessage: [
    { key: 'messageContent', label: 'Message Content', type: 'textarea', placeholder: 'Enter your message...' },
  ],
  buttonMessage: [
    { key: 'messageContent', label: 'Message', type: 'textarea', placeholder: 'Enter your message...' },
    { key: 'buttons', label: 'Buttons (max 3)', type: 'buttons' },
    { key: 'variableName', label: 'Save tapped button to variable', type: 'text', placeholder: 'e.g. user_choice' },
  ],
  mediaMessage: [
    { key: 'mediaUrl', label: 'Media URL', type: 'text', placeholder: 'https://example.com/image.jpg' },
    { key: 'caption', label: 'Caption', type: 'text', placeholder: 'Optional caption...' },
  ],
  listMessage: [
    { key: 'messageContent', label: 'Message Body', type: 'textarea', placeholder: 'Pick an option below...' },
    { key: 'buttonLabel', label: 'Trigger button label', type: 'text', placeholder: 'View options' },
    { key: 'items', label: 'List items (one per line, max 10)', type: 'textarea', placeholder: 'Pizza\nBurger\nSalad' },
    { key: 'variableName', label: 'Save selected row to variable', type: 'text', placeholder: 'e.g. user_choice' },
  ],
  templateMessage: [
    { key: 'template', label: 'Template', type: 'templatePicker' },
  ],
  productMessage: [
    { key: 'productId', label: 'Product ID', type: 'text', placeholder: 'Enter product ID' },
    { key: 'catalogId', label: 'Catalog ID', type: 'text', placeholder: 'Enter catalog ID' },
  ],
  apiRequest: [
    { key: 'method', label: 'HTTP Method', type: 'select', options: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'] },
    { key: 'url', label: 'URL', type: 'text', placeholder: 'https://api.example.com/endpoint  •  supports {{vars}}' },
    { key: 'headers', label: 'Headers (JSON)', type: 'textarea', placeholder: '{"Authorization": "Bearer ..."}' },
    { key: 'body', label: 'Body (JSON or text)', type: 'textarea', placeholder: '{"name": "{{user_answer}}"}' },
    { key: 'responseVariable', label: 'Save response to variable', type: 'text', placeholder: 'e.g. api_response' },
  ],
  condition: [
    { key: 'condition', label: 'Condition Expression', type: 'textarea', placeholder: '{{user_answer}} contains yes' },
  ],
  delayWait: [
    { key: 'duration', label: 'Duration', type: 'number', placeholder: '5' },
    { key: 'unit', label: 'Unit', type: 'select', options: ['seconds', 'minutes', 'hours'] },
  ],
  tagUser: [
    { key: 'tagName', label: 'Tag Name', type: 'text', placeholder: 'e.g. vip-customer' },
  ],
  assignAgent: [
    { key: 'agentId', label: 'Agent ID', type: 'text', placeholder: 'Enter agent ID or name' },
  ],
  askQuestion: [
    { key: 'questionText', label: 'Question', type: 'textarea', placeholder: 'What would you like to ask?' },
    { key: 'variableName', label: 'Save answer to variable', type: 'text', placeholder: 'e.g. user_answer' },
  ],
  captureEmailPhone: [
    { key: 'captureType', label: 'Capture Type', type: 'select', options: ['email', 'phone'] },
    { key: 'variableName', label: 'Save to variable', type: 'text', placeholder: 'e.g. user_email' },
  ],
  locationPicker: [
    { key: 'promptMessage', label: 'Prompt Message', type: 'textarea', placeholder: 'Please share your location' },
    { key: 'variableName', label: 'Save location to variable', type: 'text', placeholder: 'e.g. user_location' },
  ],
  setAttribute: [
    { key: 'setAttribute', label: 'Attribute', type: 'setAttribute' },
  ],
}

// Node type → display color
const NODE_TYPE_COLORS = {
  webhookTrigger: '#34d399',
  textMessage: '#a78bfa',
  buttonMessage: '#a78bfa',
  mediaMessage: '#a78bfa',
  listMessage: '#a78bfa',
  templateMessage: '#a78bfa',
  productMessage: '#a78bfa',
  apiRequest: '#f87171',
  condition: '#fb923c',
  delayWait: '#2dd4bf',
  tagUser: '#2dd4bf',
  assignAgent: '#2dd4bf',
  askQuestion: '#60a5fa',
  captureEmailPhone: '#60a5fa',
  locationPicker: '#60a5fa',
  setAttribute: '#0D9488',
}

// Node type → icon
function NodeTypeIcon({ nodeType, color }) {
  const icons = {
    webhookTrigger: <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />,
    textMessage: <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />,
    buttonMessage: <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h7" />,
    mediaMessage: <path strokeLinecap="round" strokeLinejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />,
    condition: <path strokeLinecap="round" strokeLinejoin="round" d="M8 9l4-4 4 4m0 6l-4 4-4-4" />,
    delayWait: <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />,
    apiRequest: <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9" />,
    askQuestion: <path strokeLinecap="round" strokeLinejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />,
  }
  const d = icons[nodeType]
  return (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke={color || '#a78bfa'} strokeWidth={2}>
      {d || <path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />}
    </svg>
  )
}

// ─── Shared input style helpers ───────────────────────────────────────────────
const inputStyle = {
  background: 'rgba(255,255,255,0.05)',
  border: '1px solid rgba(255,255,255,0.1)',
  color: '#e2e8f0',
  borderRadius: 10,
}
const inputFocusStyle = { borderColor: '#7C3AED', boxShadow: '0 0 0 3px rgba(124,58,237,0.2)' }
const inputBlurStyle = { borderColor: 'rgba(255,255,255,0.1)', boxShadow: 'none' }

function StyledInput({ type = 'text', value, onChange, placeholder, className = '' }) {
  return (
    <input
      type={type}
      value={value ?? ''}
      onChange={onChange}
      placeholder={placeholder}
      className={`w-full px-3 py-2 text-sm focus:outline-none transition-all ${className}`}
      style={inputStyle}
      onFocus={(e) => Object.assign(e.target.style, inputFocusStyle)}
      onBlur={(e) => Object.assign(e.target.style, inputBlurStyle)}
    />
  )
}

function StyledTextarea({ value, onChange, placeholder, rows = 4 }) {
  return (
    <textarea
      value={value ?? ''}
      onChange={onChange}
      placeholder={placeholder}
      rows={rows}
      className="w-full px-3 py-2 text-sm focus:outline-none transition-all resize-none"
      style={{ ...inputStyle, borderRadius: 10 }}
      onFocus={(e) => Object.assign(e.target.style, { ...inputStyle, ...inputFocusStyle })}
      onBlur={(e) => Object.assign(e.target.style, { ...inputStyle, ...inputBlurStyle })}
    />
  )
}

function StyledSelect({ value, onChange, options }) {
  return (
    <select
      value={value ?? options[0]}
      onChange={onChange}
      className="w-full px-3 py-2 text-sm focus:outline-none transition-all appearance-none"
      style={{ ...inputStyle, cursor: 'pointer' }}
      onFocus={(e) => Object.assign(e.target.style, { ...inputStyle, ...inputFocusStyle })}
      onBlur={(e) => Object.assign(e.target.style, { ...inputStyle, ...inputBlurStyle })}
    >
      {options.map((opt) => (
        <option key={opt} value={opt} style={{ background: '#1e1e2e', color: '#e2e8f0' }}>{opt}</option>
      ))}
    </select>
  )
}

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

/** Pulls {{1}}, {{2}}, … from a template body and returns sorted unique indices. */
function extractVariableIndices(body) {
  if (!body) return []
  const matches = body.matchAll(/\{\{(\d+)\}\}/g)
  const set = new Set()
  for (const m of matches) set.add(Number(m[1]))
  return Array.from(set).sort((a, b) => a - b)
}

/**
 * Picks a template + fills its variables in one field. Writes three keys back
 * onto the action config so ActionExecutor sees them at run time:
 *  - templateName
 *  - languageCode
 *  - variables (positional list aligned with {{1}}, {{2}}…)
 */
function TemplatePickerField({ config, onConfigChange }) {
  const wabaId = decodeJwt(localStorage.getItem('smartx_auth_token'))?.wabaId
  const [templates, setTemplates] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!wabaId) { setLoading(false); return }
    templateService.list(wabaId)
      .then((r) => setTemplates(Array.isArray(r.data) ? r.data : []))
      .catch((e) => setError(e.response?.data?.message ?? e.message))
      .finally(() => setLoading(false))
  }, [wabaId])

  const approved = templates.filter((t) => t.metaStatus === 'APPROVED')
  // The currently chosen template is identified by name+lang. We look it up
  // again on every render so a Refresh-from-Meta elsewhere flows through.
  const selected = approved.find(
    (t) => t.name === config.templateName && t.languageCode === config.languageCode
  )
  const indices = extractVariableIndices(selected?.bodyText)

  function chooseTemplate(t) {
    onConfigChange({
      ...config,
      templateName: t.name,
      languageCode: t.languageCode,
      // Reset variables to a blank slot per index so save serializes a stable list.
      variables: extractVariableIndices(t.bodyText).map(() => ''),
    })
  }

  function setVariable(slot, value) {
    const cur = Array.isArray(config.variables) ? [...config.variables] : []
    while (cur.length < slot + 1) cur.push('')
    cur[slot] = value
    onConfigChange({ ...config, variables: cur })
  }

  const preview = (() => {
    if (!selected) return ''
    let body = selected.bodyText
    indices.forEach((i, slot) => {
      const v = (config.variables ?? [])[slot]
      if (v) body = body.replaceAll(`{{${i}}}`, v)
    })
    return body
  })()

  return (
    <div className="mb-4">
      <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>
        Template
      </label>

      {loading && <p className="text-xs text-gray-400">Loading templates…</p>}
      {error && <p className="text-xs text-red-400">{error}</p>}

      {!loading && approved.length === 0 && (
        <p className="text-xs text-gray-400 italic">
          No APPROVED templates yet. Create one in Templates page and wait for Meta approval.
        </p>
      )}

      {approved.length > 0 && (
        <select
          value={selected ? `${selected.name}|${selected.languageCode}` : ''}
          onChange={(e) => {
            const [name, lang] = e.target.value.split('|')
            const t = approved.find((x) => x.name === name && x.languageCode === lang)
            if (t) chooseTemplate(t)
          }}
          className="w-full px-3 py-2 text-sm focus:outline-none transition-all appearance-none mb-3"
          style={{ ...inputStyle, cursor: 'pointer' }}
        >
          <option value="" style={{ background: '#1e1e2e', color: '#e2e8f0' }}>— Pick a template —</option>
          {approved.map((t) => (
            <option key={t.id} value={`${t.name}|${t.languageCode}`} style={{ background: '#1e1e2e', color: '#e2e8f0' }}>
              {t.name} ({t.languageCode}) — {t.category}
            </option>
          ))}
        </select>
      )}

      {selected && indices.length > 0 && (
        <div className="space-y-2 mb-3">
          <p className="text-[10px] uppercase font-semibold" style={{ color: '#94a3b8' }}>Variables</p>
          {indices.map((i, slot) => (
            <div key={i} className="flex gap-2 items-center">
              <span className="text-xs font-mono w-10 flex-shrink-0" style={{ color: '#94a3b8' }}>{`{{${i}}}`}</span>
              <StyledInput
                value={(config.variables ?? [])[slot] ?? ''}
                onChange={(e) => setVariable(slot, e.target.value)}
                placeholder={`value or {{flow_var}}`}
              />
            </div>
          ))}
          <p className="text-[10px]" style={{ color: '#64748b' }}>
            Use `{`{{var}}`}` to inject any captured flow variable (e.g. {`{{user_name}}`}).
          </p>
        </div>
      )}

      {selected && (
        <div>
          <p className="text-[10px] uppercase font-semibold mb-1" style={{ color: '#94a3b8' }}>Preview</p>
          <div className="px-3 py-2 text-xs rounded-md whitespace-pre-wrap" style={{ background: '#0f172a', color: '#cbd5e1', border: '1px solid #1e293b' }}>
            {preview}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function NodeConfigPanel() {
  const selectedNodeId = useWorkflowStore((s) => s.selectedNodeId)
  const nodes = useWorkflowStore((s) => s.nodes)
  const saveNodeConfig = useWorkflowStore((s) => s.saveNodeConfig)
  const setSelectedNodeId = useWorkflowStore((s) => s.setSelectedNodeId)

  const node = nodes.find((n) => n.id === selectedNodeId) ?? null

  const [config, setConfig] = useState({})
  const [nodeLabel, setNodeLabel] = useState('')

  useEffect(() => {
    if (node) {
      setConfig({ ...(node.data?.config ?? {}) })
      setNodeLabel(node.data?.label ?? '')
    }
  }, [selectedNodeId]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!node) return null

  const nodeType = node.data?.nodeType ?? node.type?.replace('Node', '') ?? ''
  const fields = FIELD_CONFIGS[nodeType] ?? []
  const accentColor = NODE_TYPE_COLORS[nodeType] ?? '#a78bfa'

  function handleChange(key, value) {
    setConfig((prev) => ({ ...prev, [key]: value }))
  }

  function handleDone() {
    saveNodeConfig(node.id, config, nodeLabel)
    setSelectedNodeId(null)
  }

  // ── Field renderers ──────────────────────────────────────────
  function renderField(field) {
    const value = config[field.key]

    if (field.type === 'templatePicker') {
      return (
        <TemplatePickerField
          key={field.key}
          config={config}
          onConfigChange={(next) => setConfig(next)}
        />
      )
    }

    if (field.type === 'textarea') {
      return (
        <div key={field.key} className="mb-4">
          <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{field.label}</label>
          <StyledTextarea
            value={value}
            onChange={(e) => handleChange(field.key, e.target.value)}
            placeholder={field.placeholder}
          />
        </div>
      )
    }

    if (field.type === 'select') {
      return (
        <div key={field.key} className="mb-4">
          <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{field.label}</label>
          <StyledSelect
            value={value}
            onChange={(e) => handleChange(field.key, e.target.value)}
            options={field.options}
          />
        </div>
      )
    }

    if (field.type === 'buttons') {
      const buttons = Array.isArray(value) ? value : []
      return (
        <div key={field.key} className="mb-4">
          <label className="block text-xs font-semibold mb-2 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{field.label}</label>
          {/* Pill previews */}
          {buttons.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-2">
              {buttons.map((btn, i) => (
                <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium" style={{ background: 'rgba(124,58,237,0.15)', color: '#a78bfa', border: '1px solid rgba(124,58,237,0.3)' }}>
                  {btn || `Button ${i + 1}`}
                </span>
              ))}
            </div>
          )}
          <div className="space-y-2">
            {buttons.map((btn, i) => (
              <div key={i} className="flex gap-2 items-center">
                <StyledInput
                  value={btn}
                  onChange={(e) => {
                    const updated = [...buttons]
                    updated[i] = e.target.value
                    handleChange('buttons', updated)
                  }}
                  placeholder={`Button ${i + 1}`}
                  className="flex-1"
                />
                <button
                  type="button"
                  onClick={() => handleChange('buttons', buttons.filter((_, j) => j !== i))}
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors"
                  style={{ background: 'rgba(220,38,38,0.1)', color: '#f87171' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.2)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.1)' }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
            {buttons.length < 3 && (
              <button
                type="button"
                onClick={() => handleChange('buttons', [...buttons, ''])}
                className="flex items-center gap-1.5 text-xs font-semibold transition-colors"
                style={{ color: '#a78bfa' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#c4b5fd' }}
                onMouseLeave={(e) => { e.currentTarget.style.color = '#a78bfa' }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Add Button
              </button>
            )}
          </div>
        </div>
      )
    }

    if (field.type === 'listItems') {
      const items = Array.isArray(value) ? value : []
      return (
        <div key={field.key} className="mb-4">
          <label className="block text-xs font-semibold mb-2 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{field.label}</label>
          <div className="space-y-2">
            {items.map((item, i) => (
              <div key={i} className="flex gap-2 items-center">
                <StyledInput
                  value={item.title ?? ''}
                  onChange={(e) => {
                    const updated = [...items]
                    updated[i] = { ...updated[i], title: e.target.value }
                    handleChange('listItems', updated)
                  }}
                  placeholder={`Item ${i + 1}`}
                  className="flex-1"
                />
                <button
                  type="button"
                  onClick={() => handleChange('listItems', items.filter((_, j) => j !== i))}
                  className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 transition-colors"
                  style={{ background: 'rgba(220,38,38,0.1)', color: '#f87171' }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.2)' }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(220,38,38,0.1)' }}
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={() => handleChange('listItems', [...items, { title: '' }])}
              className="flex items-center gap-1.5 text-xs font-semibold transition-colors"
              style={{ color: '#a78bfa' }}
              onMouseEnter={(e) => { e.currentTarget.style.color = '#c4b5fd' }}
              onMouseLeave={(e) => { e.currentTarget.style.color = '#a78bfa' }}
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
              </svg>
              Add Item
            </button>
          </div>
        </div>
      )
    }

    if (field.type === 'setAttribute') {
      // Collect all variable names saved across the flow from other nodes
      const flowNodes = useWorkflowStore.getState().nodes
      const flowVariables = []
      for (const n of flowNodes) {
        const c = n.data?.config ?? {}
        // variableName fields (askQuestion, buttonMessage, listMessage, captureEmailPhone, locationPicker)
        if (c.variableName) flowVariables.push(c.variableName)
        // responseVariable from apiRequest
        if (c.responseVariable) flowVariables.push(c.responseVariable)
      }
      // Deduplicate and add built-ins
      const BUILTIN = ['usrmsg', 'response', 'user_name', 'user_phone', 'user_email', 'user_location']
      const allAttrs = [...new Set([...BUILTIN, ...flowVariables])].filter(Boolean)

      const customAttrs = Array.isArray(config._customAttributes) ? config._customAttributes : []
      const withCustom = [...new Set([...allAttrs, ...customAttrs])]

      const [newAttr, setNewAttr] = useState('')
      const [showAddAttr, setShowAddAttr] = useState(false)

      return (
        <div key={field.key} className="mb-4 space-y-4">
          {/* ── Attribute selector ── */}
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>
              Select Attribute
            </label>
            <p className="text-[10px] mb-2" style={{ color: '#475569' }}>
              Attributes hold captured variable values from the flow. Select one to assign a new value.
            </p>
            <div className="relative">
              <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: '#2dd4bf' }}>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <select
                value={config.attribute ?? ''}
                onChange={(e) => handleChange('attribute', e.target.value)}
                className="w-full pl-8 pr-3 py-2 text-sm focus:outline-none transition-all appearance-none"
                style={{ ...inputStyle, cursor: 'pointer' }}
                onFocus={(e) => Object.assign(e.target.style, { ...inputStyle, ...inputFocusStyle })}
                onBlur={(e) => Object.assign(e.target.style, { ...inputStyle, ...inputBlurStyle })}
              >
                <option value="" style={{ background: '#1e1e2e', color: '#64748b' }}>Select attribute</option>
                {withCustom.map((attr) => (
                  <option key={attr} value={attr} style={{ background: '#1e1e2e', color: '#e2e8f0' }}>
                    {attr}
                  </option>
                ))}
              </select>
            </div>

            {/* Add custom attribute */}
            {!showAddAttr ? (
              <button
                type="button"
                onClick={() => setShowAddAttr(true)}
                className="mt-2 flex items-center gap-1 text-xs transition-colors"
                style={{ color: '#2dd4bf' }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#5eead4' }}
                onMouseLeave={(e) => { e.currentTarget.style.color = '#2dd4bf' }}
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Add custom attribute
              </button>
            ) : (
              <div className="mt-2 flex gap-2">
                <input
                  type="text"
                  value={newAttr}
                  onChange={(e) => setNewAttr(e.target.value)}
                  placeholder="e.g. order_id"
                  className="flex-1 px-2.5 py-1.5 text-xs focus:outline-none transition-all"
                  style={{ ...inputStyle, borderRadius: 8 }}
                  onFocus={(e) => Object.assign(e.target.style, inputFocusStyle)}
                  onBlur={(e) => Object.assign(e.target.style, inputBlurStyle)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && newAttr.trim()) {
                      handleChange('_customAttributes', [...customAttrs, newAttr.trim()])
                      handleChange('attribute', newAttr.trim())
                      setNewAttr('')
                      setShowAddAttr(false)
                    }
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (newAttr.trim()) {
                      handleChange('_customAttributes', [...customAttrs, newAttr.trim()])
                      handleChange('attribute', newAttr.trim())
                      setNewAttr('')
                    }
                    setShowAddAttr(false)
                  }}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-white"
                  style={{ background: '#0D9488' }}
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => { setNewAttr(''); setShowAddAttr(false) }}
                  className="px-2 py-1.5 rounded-lg text-xs"
                  style={{ color: '#64748b' }}
                >
                  Cancel
                </button>
              </div>
            )}
          </div>

          {/* ── Value input ── */}
          <div>
            <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>
              Enter or paste value
            </label>
            <StyledInput
              value={config.value ?? ''}
              onChange={(e) => handleChange('value', e.target.value)}
              placeholder="Type value..."
            />
            <p className="text-[10px] mt-1.5" style={{ color: '#475569' }}>
              Use <code className="font-mono" style={{ color: '#2dd4bf' }}>{'{{variable}}'}</code> to reference another captured variable.
            </p>
          </div>
        </div>
      )
    }

    // Default: text / number
    return (
      <div key={field.key} className="mb-4">
        <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>{field.label}</label>
        <StyledInput
          type={field.type === 'number' ? 'number' : 'text'}
          value={value}
          onChange={(e) => handleChange(field.key, e.target.value)}
          placeholder={field.placeholder}
        />
      </div>
    )
  }

  return (
    <div
      className="flex flex-col h-full flex-shrink-0"
      style={{ width: 320, minWidth: 320, background: '#1e1e2e', borderLeft: '1px solid rgba(255,255,255,0.06)' }}
    >
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3.5 flex-shrink-0" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: `${accentColor}20` }}>
          <NodeTypeIcon nodeType={nodeType} color={accentColor} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: accentColor }}>Configure Node</p>
          <p className="text-xs truncate mt-0.5" style={{ color: '#64748b' }}>{nodeType}</p>
        </div>
        <button
          type="button"
          onClick={() => setSelectedNodeId(null)}
          aria-label="Close configuration panel"
          className="p-1.5 rounded-lg transition-colors focus:outline-none flex-shrink-0"
          style={{ color: '#64748b' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.08)'; e.currentTarget.style.color = '#94a3b8' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#64748b' }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      </div>

      {/* Scrollable fields */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        {/* Node Label */}
        <div className="mb-5">
          <label className="block text-xs font-semibold mb-1.5 uppercase tracking-wide" style={{ color: '#94a3b8' }}>
            <span className="flex items-center gap-1.5">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" />
              </svg>
              Node Label
            </span>
          </label>
          <StyledInput
            value={nodeLabel}
            onChange={(e) => setNodeLabel(e.target.value)}
            placeholder="Enter node label"
          />
        </div>

        {/* Divider */}
        {fields.length > 0 && (
          <div className="mb-4" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }} />
        )}

        {/* Dynamic fields */}
        {fields.map((field) => renderField(field))}

        {/* API Request: live test with response preview */}
        {nodeType === 'apiRequest' && (
          <ApiRequestTester config={config} responseVar={config.responseVariable} />
        )}

        {/* Condition hint + syntax cheatsheet */}
        {nodeType === 'condition' && (
          <div className="rounded-xl px-3.5 py-3 mt-1" style={{ background: 'rgba(249,115,22,0.1)', border: '1px solid rgba(249,115,22,0.25)' }}>
            <div className="flex items-start gap-2.5 mb-2">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 flex-shrink-0 mt-0.5" style={{ color: '#fb923c' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p className="text-xs leading-relaxed" style={{ color: '#fdba74' }}>
                Connect the <strong style={{ color: '#fb923c' }}>True</strong> and <strong style={{ color: '#fb923c' }}>False</strong> outputs to different nodes. Comparisons are case-insensitive string matches after <code className="font-mono">{'{{var}}'}</code> substitution.
              </p>
            </div>
            <div className="space-y-1 text-[11px] font-mono leading-relaxed" style={{ color: '#fed7aa' }}>
              <div><span style={{ color: '#fb923c' }}>{'{{mood}}'}</span> == happy</div>
              <div><span style={{ color: '#fb923c' }}>{'{{role}}'}</span> != admin</div>
              <div><span style={{ color: '#fb923c' }}>{'{{message}}'}</span> contains urgent</div>
              <div><span style={{ color: '#fb923c' }}>{'{{user_name}}'}</span> is empty</div>
              <div><span style={{ color: '#fb923c' }}>{'{{api_response.error}}'}</span> is not empty</div>
              <div><span style={{ color: '#fb923c' }}>{'{{api_response.error}}'}</span> <span style={{ color: '#94a3b8' }}>// truthy if non-blank</span></div>
            </div>
          </div>
        )}

        {/* No fields fallback */}
        {fields.length === 0 && (
          <div className="flex flex-col items-center py-8 text-center">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ background: 'rgba(255,255,255,0.05)' }}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" style={{ color: '#475569' }} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <p className="text-xs" style={{ color: '#475569' }}>No configuration needed for this node.</p>
          </div>
        )}
      </div>

      {/* Apply Changes button */}
      <div className="px-4 py-4 flex-shrink-0" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <button
          type="button"
          onClick={handleDone}
          className="w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-all focus:outline-none"
          style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
          onMouseEnter={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, #6d28d9, #5b21b6)' }}
          onMouseLeave={(e) => { e.currentTarget.style.background = 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
        >
          Apply Changes
        </button>
      </div>
    </div>
  )
}
