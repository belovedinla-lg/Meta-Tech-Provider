function WorkflowCard({ workflow, onClick, onDuplicate }) {
  const { id, name, triggerType, isActive: isActiveField, active, updatedAt } = workflow
  const isActive = isActiveField ?? active ?? false

  const triggerLabels = {
    KEYWORD_MATCH: 'Keyword Match',
    MESSAGE_RECEIVED: 'Message Received',
    ACCOUNT_STATUS_CHANGE: 'Account Status Change',
  }

  const triggerIcons = {
    KEYWORD_MATCH: <path strokeLinecap="round" strokeLinejoin="round" d="M7 20l4-16m2 16l4-16M6 9h14M4 15h14" />,
    MESSAGE_RECEIVED: <path strokeLinecap="round" strokeLinejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />,
    ACCOUNT_STATUS_CHANGE: <path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />,
  }

  function relativeTime(dateStr) {
    if (!dateStr) return '—'
    const diff = Date.now() - new Date(dateStr).getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return 'just now'
    if (mins < 60) return `${mins}m ago`
    const hrs = Math.floor(mins / 60)
    if (hrs < 24) return `${hrs}h ago`
    const days = Math.floor(hrs / 24)
    if (days < 30) return `${days}d ago`
    return new Date(dateStr).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onClick(id)}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onClick(id)}
      aria-label={`Open workflow: ${name}`}
      className="group relative bg-white rounded-2xl border border-gray-100 shadow-sm cursor-pointer select-none overflow-hidden transition-all duration-200 hover:shadow-xl hover:-translate-y-0.5 focus:outline-none focus:ring-2 focus:ring-purple-400"
    >
      {/* Gradient left border accent */}
      <div className="absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl"
        style={{ background: isActive ? 'linear-gradient(180deg, #16A34A, #22c55e)' : 'linear-gradient(180deg, #9ca3af, #d1d5db)' }} />

      <div className="pl-5 pr-4 pt-4 pb-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h3 className="text-base font-semibold text-gray-900 truncate leading-snug">{name}</h3>
          <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold"
            style={isActive ? { background: 'rgba(22,163,74,0.1)', color: '#16A34A' } : { background: 'rgba(107,114,128,0.1)', color: '#6b7280' }}
            aria-label={isActive ? 'Active' : 'Inactive'}
          >
            {isActive ? (
              <span className="relative flex h-1.5 w-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-green-500" />
              </span>
            ) : <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />}
            {isActive ? 'Active' : 'Inactive'}
          </span>
        </div>

        <div className="mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium"
            style={{ background: 'rgba(99,102,241,0.08)', color: '#4f46e5' }}>
            {triggerIcons[triggerType] && (
              <svg xmlns="http://www.w3.org/2000/svg" className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                {triggerIcons[triggerType]}
              </svg>
            )}
            {triggerLabels[triggerType] ?? triggerType ?? 'Unknown trigger'}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-gray-400">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            {relativeTime(updatedAt)}
          </div>
          <div className="flex items-center gap-1.5">
            {onDuplicate && (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onDuplicate(id) }}
                onKeyDown={(e) => e.stopPropagation()}
                aria-label="Duplicate workflow"
                title="Duplicate"
                className="p-1 rounded text-gray-400 hover:text-purple-600 hover:bg-purple-50 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
              </button>
            )}
            <span className="text-gray-300 group-hover:text-purple-500 transition-colors">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
              </svg>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}

export default WorkflowCard
