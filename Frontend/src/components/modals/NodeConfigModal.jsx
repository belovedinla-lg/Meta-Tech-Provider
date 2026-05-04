import { useState } from 'react'
import { validateNodeConfig } from '../../utils/validation'

const NODE_TYPE_LABELS = {
  KEYWORD_MATCH: 'Keyword Match',
  MESSAGE_RECEIVED: 'Message Received',
  ACCOUNT_STATUS_CHANGE: 'Account Status Change',
  SEND_TEXT_MESSAGE: 'Send Text Message',
  SEND_TEMPLATE_MESSAGE: 'Send Template Message',
  WEBHOOK_FORWARD: 'Webhook Forward',
  START: 'Start',
  CONDITION: 'Condition',
}

export default function NodeConfigModal({ node, onSave, onClose }) {
  const [config, setConfig] = useState(node?.data?.config ?? {})
  const [errors, setErrors] = useState({})

  if (!node) return null

  const nodeType = node.data.nodeType
  const title = NODE_TYPE_LABELS[nodeType] ?? nodeType

  function handleChange(field, value) {
    setConfig((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  function handleSubmit(e) {
    e.preventDefault()
    const { valid, errors: validationErrors } = validateNodeConfig(nodeType, config)
    if (!valid) {
      setErrors(validationErrors)
      return
    }
    onSave(node.id, config)
    onClose()
  }

  function renderFields() {
    switch (nodeType) {
      case 'KEYWORD_MATCH':
        return (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="keyword-input">
              Keyword
            </label>
            <input
              id="keyword-input"
              type="text"
              value={config.keyword ?? ''}
              onChange={(e) => handleChange('keyword', e.target.value)}
              aria-label="Keyword"
              aria-describedby={errors.keyword ? 'keyword-error' : undefined}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="Enter keyword..."
            />
            {errors.keyword && (
              <p id="keyword-error" className="mt-1 text-xs text-red-600" role="alert">
                {errors.keyword}
              </p>
            )}
          </div>
        )

      case 'MESSAGE_RECEIVED':
      case 'ACCOUNT_STATUS_CHANGE':
        return (
          <p className="text-sm text-gray-500 italic">No additional configuration required.</p>
        )

      case 'SEND_TEXT_MESSAGE':
        return (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="message-input">
              Message
            </label>
            <textarea
              id="message-input"
              value={config.message ?? ''}
              onChange={(e) => handleChange('message', e.target.value)}
              aria-label="Message body"
              aria-describedby={errors.message ? 'message-error' : undefined}
              rows={4}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
              placeholder="Enter message..."
            />
            {errors.message && (
              <p id="message-error" className="mt-1 text-xs text-red-600" role="alert">
                {errors.message}
              </p>
            )}
          </div>
        )

      case 'SEND_TEMPLATE_MESSAGE':
        return (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="template-name-input">
                Template Name
              </label>
              <input
                id="template-name-input"
                type="text"
                value={config.templateName ?? ''}
                onChange={(e) => handleChange('templateName', e.target.value)}
                aria-label="Template name"
                aria-describedby={errors.templateName ? 'template-name-error' : undefined}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. welcome_message"
              />
              {errors.templateName && (
                <p id="template-name-error" className="mt-1 text-xs text-red-600" role="alert">
                  {errors.templateName}
                </p>
              )}
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="language-code-input">
                Language Code
              </label>
              <input
                id="language-code-input"
                type="text"
                value={config.languageCode ?? ''}
                onChange={(e) => handleChange('languageCode', e.target.value)}
                aria-label="Language code"
                aria-describedby={errors.languageCode ? 'language-code-error' : undefined}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. en_US"
              />
              {errors.languageCode && (
                <p id="language-code-error" className="mt-1 text-xs text-red-600" role="alert">
                  {errors.languageCode}
                </p>
              )}
            </div>
          </div>
        )

      case 'WEBHOOK_FORWARD':
        return (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1" htmlFor="url-input">
              Webhook URL
            </label>
            <input
              id="url-input"
              type="url"
              value={config.url ?? ''}
              onChange={(e) => handleChange('url', e.target.value)}
              aria-label="Webhook URL"
              aria-describedby={errors.url ? 'url-error' : undefined}
              className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="https://example.com/webhook"
            />
            {errors.url && (
              <p id="url-error" className="mt-1 text-xs text-red-600" role="alert">
                {errors.url}
              </p>
            )}
          </div>
        )

      default:
        return (
          <p className="text-sm text-gray-500 italic">No additional configuration required.</p>
        )
    }
  }

  const isReadOnly = nodeType === 'MESSAGE_RECEIVED' || nodeType === 'ACCOUNT_STATUS_CHANGE'

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
    >
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md mx-4 p-6">
        {/* Header */}
        <div className="flex items-center justify-between mb-5">
          <h2 id="modal-title" className="text-lg font-semibold text-gray-900">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="text-gray-400 hover:text-gray-600 transition-colors p-1 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z" clipRule="evenodd" />
            </svg>
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} noValidate>
          <div className="mb-6">
            {renderFields()}
          </div>

          {/* Footer */}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel configuration"
              className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-gray-400"
            >
              Cancel
            </button>
            {!isReadOnly && (
              <button
                type="submit"
                aria-label="Save node configuration"
                className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                Save
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  )
}
