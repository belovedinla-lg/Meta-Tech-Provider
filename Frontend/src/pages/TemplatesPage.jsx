import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { templateService } from '../services/templateService'
import UserMenu from '../components/UserMenu'

/** Returns a blob URL for a File, revoked on unmount/file change. */
function useFileUrl(file) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (!file) { setUrl(null); return }
    const u = URL.createObjectURL(file)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [file])
  return url
}

/** Replace {{1}}, {{2}}… with the matching example, or leave the token if no example. */
function fillVars(text, examples) {
  if (!text) return ''
  let out = text
  examples.forEach((v, i) => {
    if (v) out = out.replaceAll(`{{${i + 1}}}`, v)
  })
  return out
}

function nowHHMM() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Renders a single bubble (header / body / footer / URL buttons) with WhatsApp-ish styling. */
function BubbleBody({ headerFormat, headerText, headerFileUrl, headerLabel, bodyText, footerText, urlButtons }) {
  return (
    <div className="bg-white rounded-md shadow px-2 pt-2 pb-1 max-w-[260px]">
      {headerFormat === 'TEXT' && headerText && (
        <div className="font-semibold text-gray-900 text-sm mb-1 break-words">{headerText}</div>
      )}
      {headerFormat === 'IMAGE' && (
        <div className="mb-1 rounded overflow-hidden bg-gray-200 flex items-center justify-center" style={{ aspectRatio: '4/3' }}>
          {headerFileUrl ? (
            <img src={headerFileUrl} alt="header" className="w-full h-full object-cover" />
          ) : (
            <span className="text-xs text-gray-500">📷 Image header</span>
          )}
        </div>
      )}
      {headerFormat === 'VIDEO' && (
        <div className="mb-1 rounded overflow-hidden bg-gray-800 text-white flex items-center justify-center" style={{ aspectRatio: '4/3' }}>
          {headerFileUrl ? (
            <video src={headerFileUrl} className="w-full h-full object-cover" />
          ) : (
            <span className="text-xs">▶ Video header</span>
          )}
        </div>
      )}
      {headerFormat === 'DOCUMENT' && (
        <div className="mb-1 rounded bg-gray-100 px-2 py-2 flex items-center gap-2 text-xs text-gray-700">
          <span>📄</span><span className="truncate">{headerLabel || 'Document.pdf'}</span>
        </div>
      )}

      {bodyText && (
        <div className="text-sm text-gray-900 whitespace-pre-wrap break-words">{bodyText}</div>
      )}
      {footerText && (
        <div className="text-[11px] text-gray-500 mt-1 break-words">{footerText}</div>
      )}
      <div className="text-[10px] text-gray-400 text-right mt-0.5">{nowHHMM()}</div>

      {urlButtons && urlButtons.length > 0 && (
        <div className="-mx-2 mt-1 border-t border-gray-200">
          {urlButtons.map((b, i) => (
            <div key={i} className={`text-center text-sm py-2 text-blue-600 ${i > 0 ? 'border-t border-gray-200' : ''}`}>
              ↗ {b.text || 'URL button'}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function TemplatePreview({ form }) {
  const examples = useMemo(
    () => form.variableExamples.split(',').map((s) => s.trim()),
    [form.variableExamples]
  )
  const headerFileUrl = useFileUrl(form.headerFile)

  const isAuth = form.category === 'AUTHENTICATION'

  // Carousel mode renders the body bubble + a horizontal strip of card bubbles.
  return (
    <div className="bg-[#e6dfd5] rounded-md p-3 min-h-[400px]" style={{
      backgroundImage: 'radial-gradient(rgba(0,0,0,0.04) 1px, transparent 1px)',
      backgroundSize: '8px 8px',
    }}>
      {isAuth ? (
        <AuthPreview form={form} />
      ) : form.isCarousel ? (
        <CarouselPreview form={form} examples={examples} />
      ) : (
        <>
          <div className="flex justify-start mb-2">
            <BubbleBody
              headerFormat={form.headerFormat === 'NONE' ? null : form.headerFormat}
              headerText={fillVars(form.headerText, examples)}
              headerFileUrl={headerFileUrl}
              headerLabel={form.headerFileName}
              bodyText={fillVars(form.bodyText, examples) || <span className="italic text-gray-400">Body…</span>}
              footerText={form.footerText}
              urlButtons={(form.buttons || []).filter((b) => b.type === 'URL')}
            />
          </div>
          {(form.buttons || []).filter((b) => b.type === 'QUICK_REPLY').map((b, i) => (
            <div key={i} className="flex justify-start mb-1">
              <span className="px-3 py-1.5 rounded-full bg-white shadow text-sm text-blue-600 border border-blue-100">
                {b.text || 'Quick reply'}
              </span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

function AuthPreview({ form }) {
  // Mimic Meta's canonical authentication template message.
  const sample = '123456'
  const mins = parseInt(form.codeExpirationMinutes, 10)
  const expiry = !isNaN(mins) && mins > 0 ? `This code expires in ${mins} minute${mins === 1 ? '' : 's'}.` : null
  const otpLabel = form.otpButtonText || 'Copy code'
  return (
    <div className="flex justify-start">
      <div className="bg-white rounded-md shadow px-2 pt-2 pb-1 max-w-[260px]">
        <div className="text-sm text-gray-900">
          <span className="font-bold">{sample}</span> is your verification code.
        </div>
        {form.addSecurityRecommendation && (
          <div className="text-sm text-gray-900 mt-1">
            For your security, do not share this code.
          </div>
        )}
        {expiry && (
          <div className="text-[11px] text-gray-500 mt-1">{expiry}</div>
        )}
        <div className="text-[10px] text-gray-400 text-right mt-0.5">{nowHHMM()}</div>
        <div className="-mx-2 mt-1 border-t border-gray-200 text-center text-sm py-2 text-blue-600">
          📋 {otpLabel}
        </div>
      </div>
    </div>
  )
}

function CarouselCardPreview({ card }) {
  const url = useFileUrl(card.file)
  return (
    <div className="flex-shrink-0 w-[200px] bg-white rounded-md shadow overflow-hidden">
      <div className="bg-gray-200 flex items-center justify-center" style={{ aspectRatio: '4/3' }}>
        {url ? (
          <img src={url} alt="card" className="w-full h-full object-cover" />
        ) : (
          <span className="text-xs text-gray-500">📷 Card image</span>
        )}
      </div>
      <div className="px-2 py-2">
        <div className="text-xs text-gray-900 break-words">
          {card.bodyText || <span className="italic text-gray-400">Card body…</span>}
        </div>
        {card.buttonText && card.buttonUrl && (
          <div className="mt-1 pt-1 border-t border-gray-100 text-center text-xs text-blue-600">
            ↗ {card.buttonText}
          </div>
        )}
      </div>
    </div>
  )
}

function CarouselPreview({ form, examples }) {
  return (
    <>
      <div className="flex justify-start mb-2">
        <BubbleBody
          headerFormat={null}
          bodyText={fillVars(form.bodyText, examples) || <span className="italic text-gray-400">Body…</span>}
          urlButtons={[]}
        />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-2">
        {(form.cards || []).length === 0 ? (
          <span className="text-xs text-gray-500 italic">Add cards to see them here.</span>
        ) : form.cards.map((c, i) => (
          <CarouselCardPreview key={i} card={c} />
        ))}
      </div>
    </>
  )
}

function decodeJwt(token) {
  try {
    const payload = token.split('.')[1]
    return JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch { return null }
}

const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION']
const LANGUAGES = [
  { code: 'en_US', label: 'English (US)' },
  { code: 'en',    label: 'English' },
  { code: 'hi',    label: 'Hindi' },
  { code: 'es',    label: 'Spanish' },
  { code: 'pt_BR', label: 'Portuguese (BR)' },
]

const STATUS_STYLES = {
  APPROVED: 'bg-green-100 text-green-800',
  PENDING:  'bg-yellow-100 text-yellow-800',
  REJECTED: 'bg-red-100 text-red-800',
  FLAGGED:  'bg-amber-100 text-amber-800',
  PAUSED:   'bg-gray-200 text-gray-800',
}

function StatusBadge({ status }) {
  const cls = STATUS_STYLES[status] ?? 'bg-gray-100 text-gray-700'
  return (
    <span className={`inline-block px-2 py-0.5 rounded text-[10px] uppercase font-semibold ${cls}`}>
      {status || 'unknown'}
    </span>
  )
}

export default function TemplatesPage() {
  const claims = useMemo(() => decodeJwt(localStorage.getItem('smartx_auth_token')), [])
  const wabaId = claims?.wabaId

  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [createBusy, setCreateBusy] = useState(false)
  const [createError, setCreateError] = useState('')

  const blankForm = () => ({
    name: '',
    category: 'UTILITY',
    language: 'en_US',
    bodyText: '',
    headerFormat: 'NONE',         // NONE / TEXT / IMAGE / VIDEO / DOCUMENT
    headerText: '',
    headerFile: null,             // File obj for media headers (not persisted, just for upload)
    headerFileName: '',           // shown in UI
    footerText: '',
    variableExamples: '',         // comma-separated; we split on save
    urlButtonExample: '',
    buttons: [],                  // [{type:'QUICK_REPLY'|'URL', text, url?}]
    isCarousel: false,            // marketing-only; mutually exclusive with single header/footer/buttons
    cards: [],                    // [{file, fileName, handle, bodyText, buttonText, buttonUrl}]
    // Authentication-only knobs
    addSecurityRecommendation: false,
    codeExpirationMinutes: '',    // string in form, parsed to int on submit
    otpButtonText: 'Copy code',
  })
  const [form, setForm] = useState(blankForm())
  const [uploadingHeader, setUploadingHeader] = useState(false)
  const [uploadingCards, setUploadingCards] = useState(false)

  function load() {
    if (!wabaId) return
    setLoading(true)
    templateService.list(wabaId)
      .then((res) => setRows(Array.isArray(res.data) ? res.data : []))
      .catch((e) => setError(e.response?.data?.error ?? e.message))
      .finally(() => setLoading(false))
  }

  useEffect(load, [wabaId])

  async function handleRefresh() {
    if (!wabaId) return
    setRefreshing(true)
    setError(null)
    try {
      await templateService.refresh(wabaId)
      load()
    } catch (e) {
      setError(e.response?.data?.message ?? e.message)
    } finally {
      setRefreshing(false)
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (!wabaId) return
    setCreateBusy(true)
    setCreateError('')
    try {
      // Authentication has its own minimal payload — no header/body/footer/buttons/cards from the user.
      if (form.category === 'AUTHENTICATION') {
        const mins = form.codeExpirationMinutes === '' ? null : parseInt(form.codeExpirationMinutes, 10)
        if (mins != null && (Number.isNaN(mins) || mins < 1 || mins > 90)) {
          throw new Error('Code expiration must be between 1 and 90 minutes.')
        }
        await templateService.create({
          wabaId,
          name: form.name,
          category: 'AUTHENTICATION',
          language: form.language,
          bodyText: '',                                  // server fills the canonical text
          addSecurityRecommendation: form.addSecurityRecommendation,
          codeExpirationMinutes: mins,
          otpButtonText: form.otpButtonText || 'Copy code',
        })
        setForm(blankForm())
        setShowForm(false)
        load()
        return
      }

      const examples = form.variableExamples
        .split(',').map((s) => s.trim()).filter(Boolean)
      const buttons = (form.buttons ?? [])
        .filter((b) => b.text && (b.type !== 'URL' || b.url))
        .map((b) => b.type === 'URL'
          ? { type: 'URL', text: b.text, url: b.url }
          : { type: 'QUICK_REPLY', text: b.text })

      // Media-header templates need a sample uploaded to Meta first; we get back a handle.
      let headerHandle = null
      if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(form.headerFormat)) {
        if (!form.headerFile) {
          throw new Error(`Pick a sample ${form.headerFormat.toLowerCase()} file for the header.`)
        }
        setUploadingHeader(true)
        try {
          const upload = await templateService.uploadHeaderMedia(wabaId, form.headerFile)
          headerHandle = upload.data?.handle
          if (!headerHandle) throw new Error('Upload returned no handle')
        } finally {
          setUploadingHeader(false)
        }
      }

      const headerFormat = form.headerFormat === 'NONE' ? null : form.headerFormat

      // Carousel: upload each card's image to Meta and collect handles + texts.
      let cards = null
      if (form.isCarousel) {
        if (form.cards.length === 0) throw new Error('Add at least one card.')
        if (form.cards.some((c) => !c.file && !c.handle)) throw new Error('Every card needs an image.')
        if (form.cards.some((c) => !c.bodyText)) throw new Error('Every card needs a body.')
        setUploadingCards(true)
        try {
          cards = []
          for (const c of form.cards) {
            let h = c.handle
            if (!h) {
              const upload = await templateService.uploadHeaderMedia(wabaId, c.file)
              h = upload.data?.handle
              if (!h) throw new Error('Card image upload returned no handle')
            }
            cards.push({
              headerHandle: h,
              bodyText: c.bodyText,
              buttonText: c.buttonText || null,
              buttonUrl: c.buttonUrl || null,
            })
          }
        } finally {
          setUploadingCards(false)
        }
      }

      await templateService.create({
        wabaId,
        name: form.name,
        category: form.category,
        language: form.language,
        bodyText: form.bodyText,
        variableExamples: examples,
        // When carousel mode is on, ignore the single header/footer/buttons.
        headerFormat: form.isCarousel ? null : headerFormat,
        headerText: !form.isCarousel && headerFormat === 'TEXT' ? (form.headerText || null) : null,
        headerHandle: form.isCarousel ? null : headerHandle,
        footerText: form.isCarousel ? null : (form.footerText || null),
        buttons: form.isCarousel ? [] : buttons,
        urlButtonExample: form.isCarousel ? null : (form.urlButtonExample || null),
        cards,
      })
      setForm(blankForm())
      setShowForm(false)
      load()
    } catch (err) {
      setCreateError(err.response?.data?.message ?? err.message ?? 'Failed to create')
    } finally {
      setCreateBusy(false)
    }
  }

  /** Close the create dialog and wipe all in-progress state so the next open starts fresh. */
  function closeForm() {
    setForm(blankForm())
    setCreateError('')
    setShowForm(false)
  }

  function addCard() {
    if (form.cards.length >= 10) return
    setForm({ ...form, cards: [...form.cards, { file: null, fileName: '', handle: null, bodyText: '', buttonText: '', buttonUrl: '' }] })
  }
  function updateCard(idx, patch) {
    setForm({ ...form, cards: form.cards.map((c, i) => i === idx ? { ...c, ...patch } : c) })
  }
  function removeCard(idx) {
    setForm({ ...form, cards: form.cards.filter((_, i) => i !== idx) })
  }

  function addButton(type) {
    if (form.buttons.length >= 5) return
    const next = type === 'URL'
      ? { type: 'URL', text: '', url: '' }
      : { type: 'QUICK_REPLY', text: '' }
    setForm({ ...form, buttons: [...form.buttons, next] })
  }
  function updateButton(idx, patch) {
    const buttons = form.buttons.map((b, i) => i === idx ? { ...b, ...patch } : b)
    setForm({ ...form, buttons })
  }
  function removeButton(idx) {
    setForm({ ...form, buttons: form.buttons.filter((_, i) => i !== idx) })
  }
  const qrCount  = form.buttons.filter((b) => b.type === 'QUICK_REPLY').length
  const urlCount = form.buttons.filter((b) => b.type === 'URL').length
  const hasUrlVariable = form.buttons.some((b) => b.type === 'URL' && (b.url ?? '').includes('{{1}}'))

  async function handleDelete(t) {
    if (!confirm(`Delete template "${t.name}" (${t.languageCode})? This removes it from Meta too.`)) return
    try {
      await templateService.remove(t.id)
      load()
    } catch (e) {
      alert(e.response?.data?.message ?? 'Delete failed')
    }
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link to="/flows" className="text-sm text-gray-500 hover:text-gray-700">← Flows</Link>
          <h1 className="text-base font-bold text-gray-900">Message Templates</h1>
          {wabaId && <span className="text-xs text-gray-400 font-mono">WABA: {wabaId}</span>}
        </div>
        <UserMenu />
      </header>

      <main className="max-w-5xl mx-auto px-6 py-6">
        <div className="flex justify-between items-center mb-4">
          <p className="text-sm text-gray-600">
            Templates managed by you and synced with Meta. Approval typically takes minutes to a few hours.
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleRefresh}
              disabled={refreshing}
              className="px-3 py-1.5 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {refreshing ? 'Refreshing…' : 'Refresh from Meta'}
            </button>
            <button
              onClick={() => showForm ? closeForm() : setShowForm(true)}
              className="px-3 py-1.5 text-sm font-semibold text-white rounded-lg"
              style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
            >
              {showForm ? 'Cancel' : '+ New Template'}
            </button>
          </div>
        </div>

        {showForm && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4"
          onMouseDown={(e) => { if (e.target === e.currentTarget) closeForm() }}
        >
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[88vh] flex flex-col"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-3 border-b border-gray-200 flex items-center justify-between flex-shrink-0">
              <h2 className="text-base font-semibold text-gray-900">Create message template</h2>
              <button type="button" onClick={closeForm} className="text-gray-400 hover:text-gray-700 text-xl leading-none" aria-label="Close">×</button>
            </div>
            <div className="flex-1 flex min-h-0 overflow-hidden">
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Name</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })}
                  placeholder="order_confirmation"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                  required
                  pattern="[a-z0-9_]+"
                />
                <p className="text-[10px] text-gray-400 mt-1">Lowercase + underscores only.</p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                >
                  {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1">Language</label>
                <select
                  value={form.language}
                  onChange={(e) => setForm({ ...form, language: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                >
                  {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
                </select>
              </div>
            </div>
            {/* Authentication has a fixed shape — minimal form. Replaces every other section. */}
            {form.category === 'AUTHENTICATION' && (
              <div className="border border-blue-200 bg-blue-50 rounded-md p-3 space-y-3">
                <p className="text-xs text-blue-900">
                  Meta auto-generates the body: <span className="font-mono">*&#123;&#123;1&#125;&#125;* is your verification code.</span>
                  Configure only the toggles below.
                </p>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.addSecurityRecommendation}
                    onChange={(e) => setForm({ ...form, addSecurityRecommendation: e.target.checked })}
                  />
                  <span className="text-sm text-gray-800">
                    Append "<em>For your security, do not share this code.</em>"
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Code expires in (minutes)</label>
                  <input
                    type="number"
                    min="1"
                    max="90"
                    value={form.codeExpirationMinutes}
                    onChange={(e) => setForm({ ...form, codeExpirationMinutes: e.target.value })}
                    placeholder="Leave blank for no expiry"
                    className="w-40 px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-300"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">If set (1–90), Meta appends "This code expires in N minutes."</p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">OTP button label</label>
                  <input
                    type="text"
                    maxLength={25}
                    value={form.otpButtonText}
                    onChange={(e) => setForm({ ...form, otpButtonText: e.target.value })}
                    placeholder="Copy code"
                    className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-300"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">The button users tap to copy the code into their clipboard.</p>
                </div>
              </div>
            )}

            {/* Carousel toggle — Marketing only per Meta. Mutually exclusive with single header/footer/buttons. */}
            {form.category === 'MARKETING' && (
              <div className="border border-purple-200 bg-purple-50 rounded-md p-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isCarousel}
                    onChange={(e) => setForm({
                      ...form,
                      isCarousel: e.target.checked,
                      cards: e.target.checked && form.cards.length === 0
                        ? [{ file: null, fileName: '', handle: null, bodyText: '', buttonText: '', buttonUrl: '' }]
                        : form.cards,
                    })}
                  />
                  <span className="text-sm font-semibold text-purple-900">Make this a carousel template</span>
                </label>
                <p className="text-[11px] text-purple-700 mt-1">
                  Up to 10 swipeable cards, each with an image + body + URL button.
                  When on, the single header / footer / main buttons are skipped.
                </p>
              </div>
            )}

            {!form.isCarousel && form.category !== "AUTHENTICATION" && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Header (optional)</label>
              <div className="grid grid-cols-4 gap-2 mb-2">
                {['NONE', 'TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT'].map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setForm({ ...form, headerFormat: opt, headerText: '', headerFile: null, headerFileName: '' })}
                    className={`px-2 py-1 text-xs rounded-md border ${form.headerFormat === opt
                      ? 'bg-purple-600 text-white border-purple-600'
                      : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'}`}
                  >
                    {opt === 'NONE' ? 'None' : opt[0] + opt.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>

              {form.headerFormat === 'TEXT' && (
                <>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.headerText}
                    onChange={(e) => setForm({ ...form, headerText: e.target.value })}
                    placeholder="Order Update"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">Up to 60 chars. May contain at most one variable {`{{1}}`}.</p>
                </>
              )}

              {['IMAGE', 'VIDEO', 'DOCUMENT'].includes(form.headerFormat) && (
                <div>
                  <input
                    type="file"
                    accept={
                      form.headerFormat === 'IMAGE'    ? 'image/jpeg,image/png'
                      : form.headerFormat === 'VIDEO' ? 'video/mp4,video/3gpp'
                      : 'application/pdf'
                    }
                    onChange={(e) => {
                      const f = e.target.files?.[0]
                      if (f) setForm({ ...form, headerFile: f, headerFileName: f.name })
                    }}
                    className="block text-xs text-gray-700 file:mr-3 file:px-3 file:py-1.5 file:rounded-md file:border-0 file:bg-purple-50 file:text-purple-700 file:font-medium hover:file:bg-purple-100"
                  />
                  {form.headerFileName && (
                    <p className="text-[10px] text-gray-500 mt-1">Selected: {form.headerFileName}</p>
                  )}
                  <p className="text-[10px] text-gray-400 mt-1">
                    Sample {form.headerFormat.toLowerCase()} for Meta's review. Real media is uploaded at send time.
                    {form.headerFormat === 'IMAGE' && ' Allowed: JPEG, PNG.'}
                    {form.headerFormat === 'VIDEO' && ' Allowed: MP4, 3GPP.'}
                    {form.headerFormat === 'DOCUMENT' && ' Allowed: PDF.'}
                  </p>
                </div>
              )}
            </div>
            )}

            {form.category !== 'AUTHENTICATION' && (<>
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Body</label>
              <textarea
                value={form.bodyText}
                onChange={(e) => setForm({ ...form, bodyText: e.target.value })}
                rows={4}
                placeholder="Hi {{1}}, your order #{{2}} is on its way. Track it at https://example.com/track/{{2}}"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300 font-mono"
                required={form.category !== 'AUTHENTICATION'}
              />
              <p className="text-[10px] text-gray-400 mt-1">Use {`{{1}}, {{2}}…`} for variables.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Variable examples (comma-separated, optional)</label>
              <input
                type="text"
                value={form.variableExamples}
                onChange={(e) => setForm({ ...form, variableExamples: e.target.value })}
                placeholder="John, 12345"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
              />
              <p className="text-[10px] text-gray-400 mt-1">Sample values aligned with {`{{1}}, {{2}}`}… Meta uses these during review and is more likely to approve when present.</p>
            </div>
            </>)}

            {!form.isCarousel && form.category !== "AUTHENTICATION" && (
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1">Footer (optional)</label>
              <input
                type="text"
                maxLength={60}
                value={form.footerText}
                onChange={(e) => setForm({ ...form, footerText: e.target.value })}
                placeholder="Reply STOP to unsubscribe"
                className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300"
              />
              <p className="text-[10px] text-gray-400 mt-1">Plain text, up to 60 chars. No variables.</p>
            </div>
            )}

            {!form.isCarousel && form.category !== "AUTHENTICATION" && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="block text-xs font-semibold text-gray-600">Buttons (optional)</label>
                <div className="flex gap-2 text-[11px]">
                  <button
                    type="button"
                    onClick={() => addButton('QUICK_REPLY')}
                    disabled={qrCount >= 3}
                    className="text-purple-600 hover:underline disabled:opacity-40 disabled:no-underline"
                  >+ Quick reply ({qrCount}/3)</button>
                  <button
                    type="button"
                    onClick={() => addButton('URL')}
                    disabled={urlCount >= 2}
                    className="text-purple-600 hover:underline disabled:opacity-40 disabled:no-underline"
                  >+ URL ({urlCount}/2)</button>
                </div>
              </div>
              {form.buttons.length === 0 && (
                <p className="text-[10px] text-gray-400 italic">No buttons. Add up to 3 quick replies and 2 URLs.</p>
              )}
              <div className="space-y-2">
                {form.buttons.map((b, i) => (
                  <div key={i} className="flex gap-2 items-center">
                    <span className="text-[10px] uppercase font-semibold text-gray-500 w-16">
                      {b.type === 'URL' ? 'URL' : 'Quick'}
                    </span>
                    <input
                      type="text"
                      value={b.text}
                      onChange={(e) => updateButton(i, { text: e.target.value })}
                      maxLength={25}
                      placeholder={b.type === 'URL' ? 'Track Order' : 'Yes'}
                      className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded-md"
                    />
                    {b.type === 'URL' && (
                      <input
                        type="text"
                        value={b.url}
                        onChange={(e) => updateButton(i, { url: e.target.value })}
                        placeholder="https://example.com/track/{{1}}"
                        className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded-md font-mono"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => removeButton(i)}
                      className="text-red-500 hover:text-red-700 text-sm px-1"
                      aria-label="Remove button"
                    >×</button>
                  </div>
                ))}
              </div>
              {hasUrlVariable && (
                <div className="mt-2">
                  <label className="block text-[10px] uppercase font-semibold text-gray-500 mb-1">URL example for {`{{1}}`}</label>
                  <input
                    type="text"
                    value={form.urlButtonExample}
                    onChange={(e) => setForm({ ...form, urlButtonExample: e.target.value })}
                    placeholder="https://example.com/track/12345"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-purple-300 font-mono"
                  />
                  <p className="text-[10px] text-gray-400 mt-1">Sample full URL for Meta's review (replaces {`{{1}}`}).</p>
                </div>
              )}
            </div>
            )}

            {form.isCarousel && form.category !== "AUTHENTICATION" && (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-semibold text-gray-600">Cards ({form.cards.length}/10)</label>
                  <button
                    type="button"
                    onClick={addCard}
                    disabled={form.cards.length >= 10}
                    className="text-[11px] text-purple-600 hover:underline disabled:opacity-40 disabled:no-underline"
                  >+ Add card</button>
                </div>
                <div className="space-y-3">
                  {form.cards.map((c, i) => (
                    <div key={i} className="border border-gray-200 rounded-md p-3 space-y-2 relative">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] uppercase font-semibold text-gray-500">Card {i + 1}</span>
                        <button
                          type="button"
                          onClick={() => removeCard(i)}
                          disabled={form.cards.length <= 1}
                          className="text-red-500 hover:text-red-700 text-sm disabled:opacity-30"
                          aria-label="Remove card"
                        >× Remove</button>
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-gray-500 mb-1">Image (sample)</label>
                        <input
                          type="file"
                          accept="image/jpeg,image/png"
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            if (f) updateCard(i, { file: f, fileName: f.name, handle: null })
                          }}
                          className="block text-xs text-gray-700 file:mr-3 file:px-3 file:py-1.5 file:rounded-md file:border-0 file:bg-purple-50 file:text-purple-700 file:font-medium hover:file:bg-purple-100"
                        />
                        {c.fileName && <p className="text-[10px] text-gray-500 mt-1">{c.fileName}</p>}
                      </div>
                      <div>
                        <label className="block text-[10px] uppercase font-semibold text-gray-500 mb-1">Body</label>
                        <input
                          type="text"
                          value={c.bodyText}
                          onChange={(e) => updateCard(i, { bodyText: e.target.value })}
                          maxLength={160}
                          placeholder="Margherita Pizza — fresh basil, mozzarella, tomato."
                          className="w-full px-2 py-1 text-sm border border-gray-300 rounded-md"
                        />
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={c.buttonText}
                          onChange={(e) => updateCard(i, { buttonText: e.target.value })}
                          maxLength={25}
                          placeholder="Order now"
                          className="w-32 px-2 py-1 text-sm border border-gray-300 rounded-md"
                        />
                        <input
                          type="text"
                          value={c.buttonUrl}
                          onChange={(e) => updateCard(i, { buttonUrl: e.target.value })}
                          placeholder="https://example.com/order/margherita"
                          className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded-md font-mono"
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-gray-400 mt-2">Each card needs an image and body. URL button is optional, but if you add it, all cards should have one (Meta validates this).</p>
              </div>
            )}
            {createError && (
              <p className="text-xs text-red-600">{createError}</p>
            )}
              </div> {/* end form column */}
              <div className="w-[360px] flex-shrink-0 border-l border-gray-200 bg-gray-50 overflow-y-auto px-4 py-4">
                <p className="text-xs uppercase font-semibold text-gray-500 mb-2">Preview</p>
                <TemplatePreview form={form} />
                <p className="text-[10px] text-gray-400 mt-3">
                  Approximate rendering. Variables fill in from the examples you typed; media files preview straight from your disk.
                </p>
              </div>
            </div> {/* end body row */}
            <div className="px-5 py-3 border-t border-gray-200 flex justify-end gap-2 flex-shrink-0">
              <button
                type="button"
                onClick={closeForm}
                className="px-3 py-1.5 text-sm text-gray-600"
              >Cancel</button>
              <button
                type="submit"
                disabled={createBusy}
                className="px-4 py-1.5 text-sm font-semibold text-white rounded-md disabled:opacity-50"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
              >
                {uploadingHeader ? 'Uploading sample…'
                  : uploadingCards ? `Uploading card images…`
                  : createBusy ? 'Submitting…'
                  : 'Submit for approval'}
              </button>
            </div>
          </form>
        </div>
        )}

        {loading && <p className="text-sm text-gray-500">Loading…</p>}
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!loading && !error && rows.length === 0 && (
          <p className="text-sm text-gray-400 italic">
            No templates yet. Click "+ New Template" to create one.
          </p>
        )}

        {rows.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-3 py-2 text-left">Name</th>
                  <th className="px-3 py-2 text-left">Category</th>
                  <th className="px-3 py-2 text-left">Lang</th>
                  <th className="px-3 py-2 text-left">Status</th>
                  <th className="px-3 py-2 text-left">Body</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((t) => (
                  <tr key={t.id} className="hover:bg-gray-50">
                    <td className="px-3 py-2 font-mono text-xs font-semibold text-gray-900">{t.name}</td>
                    <td className="px-3 py-2 text-gray-600 text-xs">{t.category}</td>
                    <td className="px-3 py-2 text-gray-600 text-xs">{t.languageCode}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={t.metaStatus} />
                      {t.metaRejectionReason && (
                        <div className="text-[10px] text-red-600 mt-0.5 max-w-[160px] truncate" title={t.metaRejectionReason}>
                          {t.metaRejectionReason}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-gray-700 text-xs max-w-md">
                      {Array.isArray(t.cards) && t.cards.length > 0 && (
                        <div className="text-[10px] uppercase font-bold text-purple-600 mb-0.5">[CAROUSEL · {t.cards.length} {t.cards.length === 1 ? 'card' : 'cards'}]</div>
                      )}
                      {t.headerFormat && t.headerFormat !== 'TEXT' && (!t.cards || t.cards.length === 0) && (
                        <div className="text-[10px] uppercase font-bold text-purple-600 mb-0.5">[{t.headerFormat} header]</div>
                      )}
                      {t.headerText && (
                        <div className="font-semibold text-gray-900 truncate" title={t.headerText}>{t.headerText}</div>
                      )}
                      <div className="truncate" title={t.bodyText}>{t.bodyText}</div>
                      {t.footerText && (
                        <div className="text-gray-500 italic truncate" title={t.footerText}>{t.footerText}</div>
                      )}
                      {Array.isArray(t.buttons) && t.buttons.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {t.buttons.map((b, i) => (
                            <span key={i} className={`inline-block px-2 py-0.5 rounded text-[10px] font-medium ${b.type === 'URL' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}>
                              {b.type === 'URL' ? '↗ ' : '↩ '}{b.text}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right">
                      <button
                        onClick={() => handleDelete(t)}
                        className="text-red-600 hover:underline text-xs font-medium"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  )
}
