import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import useWorkflowStore from '../store/workflowStore'
import WorkflowCard from '../components/WorkflowCard'
import { workflowService } from '../services/workflowService'
import UserMenu from '../components/UserMenu'

const PAGE_SIZE = 10

function WorkflowList() {
  const navigate = useNavigate()
  const { workflows, workflowsLoading, workflowsError, fetchWorkflows } = useWorkflowStore()
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')

  useEffect(() => {
    fetchWorkflows()
  }, [fetchWorkflows])

  const filtered = workflows.filter((w) => w.name?.toLowerCase().includes(search.toLowerCase()))
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const pageWorkflows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const handleCardClick = (id) => navigate(`/flows/${id}`)
  const handleDuplicate = async (id) => {
    try {
      const res = await workflowService.duplicate(id)
      const newId = res.data?.id
      await fetchWorkflows()
      if (newId) navigate(`/flows/${newId}`) // open the new copy ready to edit
    } catch (err) {
      alert(err.response?.data?.message ?? 'Failed to duplicate workflow')
    }
  }
  const totalCount = workflows.length
  const activeCount = workflows.filter((w) => (w.isActive ?? w.active ?? false)).length
  const inactiveCount = totalCount - activeCount

  if (workflowsLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: '#f8fafc' }}>
        <div className="flex flex-col items-center gap-4">
          <div className="relative w-14 h-14">
            <div className="absolute inset-0 rounded-full border-4 border-purple-100" />
            <div className="absolute inset-0 rounded-full border-4 border-t-purple-600 animate-spin" />
          </div>
          <p className="text-sm font-medium text-gray-500">Loading workflows…</p>
        </div>
      </div>
    )
  }

  if (workflowsError) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: '#f8fafc' }}>
        <div className="rounded-2xl border border-red-200 bg-white shadow-lg p-8 text-center max-w-sm w-full mx-4">
          <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-7 w-7 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
          </div>
          <p className="text-gray-900 font-semibold mb-1">Failed to load workflows</p>
          <p className="text-sm text-red-600 mb-6" role="alert">{workflowsError}</p>
          <button onClick={fetchWorkflows} className="px-5 py-2 rounded-xl text-sm font-semibold text-white" style={{ background: '#7C3AED' }} aria-label="Retry loading workflows">
            Try again
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen" style={{ background: '#f8fafc' }}>
      {/* Navbar */}
      <nav className="bg-white border-b border-gray-200 sticky top-0 z-20 shadow-sm">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #25D366, #128C7E)' }}>
              <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/>
                <path d="M12 0C5.373 0 0 5.373 0 12c0 2.127.558 4.122 1.532 5.855L.057 23.428a.5.5 0 00.609.61l5.652-1.48A11.945 11.945 0 0012 24c6.627 0 12-5.373 12-12S18.627 0 12 0zm0 22c-1.907 0-3.693-.5-5.24-1.375l-.376-.214-3.894 1.02 1.04-3.793-.234-.389A9.96 9.96 0 012 12C2 6.477 6.477 2 12 2s10 4.477 10 10-4.477 10-10 10z"/>
              </svg>
            </div>
            <span className="text-base font-bold text-gray-900">SmartX Flow Builder</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={() => navigate('/inbox')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="Open inbox"
            >
              Inbox
            </button>
            <button onClick={() => navigate('/checkins')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="View agent check-ins"
            >
              Check-ins
            </button>
            <button onClick={() => navigate('/geofences')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="Manage geofences"
            >
              Geofences
            </button>
            <button onClick={() => navigate('/api-keys')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="Manage API keys"
            >
              API Keys
            </button>
            <button onClick={() => navigate('/api-docs')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="API documentation"
            >
              API Docs
            </button>
            <button onClick={() => navigate('/templates')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="Manage message templates"
            >
              Templates
            </button>
            <button onClick={() => navigate('/fallback')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="Configure fallback message"
            >
              Fallback
            </button>
            <button onClick={() => navigate('/team')}
              className="text-sm font-medium text-gray-700 hover:text-gray-900"
              aria-label="Manage team"
            >
              Team
            </button>
            <button onClick={() => navigate('/flows/new')}
              className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all shadow-sm hover:shadow-md"
              style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}
              aria-label="Create new flow"
            >
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
              New Flow
            </button>
            <UserMenu />
          </div>
        </div>
      </nav>

      <div className="max-w-6xl mx-auto px-6 py-8">
        {/* Stats */}
        <div className="grid grid-cols-3 gap-4 mb-8">
          {[
            { label: 'Total Flows', value: totalCount, color: '#7C3AED', bg: 'rgba(124,58,237,0.08)', icon: <path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /> },
            { label: 'Active', value: activeCount, color: '#16A34A', bg: 'rgba(22,163,74,0.08)', icon: <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /> },
            { label: 'Inactive', value: inactiveCount, color: '#6b7280', bg: 'rgba(107,114,128,0.08)', icon: <path strokeLinecap="round" strokeLinejoin="round" d="M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z" /> },
          ].map((stat) => (
            <div key={stat.label} className="bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-4 flex items-center gap-4">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: stat.bg, color: stat.color }}>
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>{stat.icon}</svg>
              </div>
              <div>
                <p className="text-2xl font-bold text-gray-900">{stat.value}</p>
                <p className="text-xs text-gray-500 mt-0.5">{stat.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Search + heading */}
        <div className="flex items-center justify-between mb-5 gap-4">
          <h1 className="text-xl font-bold text-gray-900 whitespace-nowrap">All Workflows</h1>
          <div className="relative max-w-xs w-full">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
              <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
            </span>
            <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1) }} placeholder="Search workflows…"
              className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 bg-white focus:outline-none transition-all"
              onFocus={(e) => { e.target.style.borderColor = '#7C3AED'; e.target.style.boxShadow = '0 0 0 3px rgba(124,58,237,0.12)' }}
              onBlur={(e) => { e.target.style.borderColor = '#e5e7eb'; e.target.style.boxShadow = 'none' }}
            />
          </div>
        </div>

        {/* Empty state */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center">
            <div className="mb-6">
              <svg width="120" height="100" viewBox="0 0 120 100" fill="none" xmlns="http://www.w3.org/2000/svg">
                <rect x="10" y="20" width="100" height="65" rx="8" fill="#f3f4f6" />
                <rect x="22" y="32" width="40" height="6" rx="3" fill="#d1d5db" />
                <rect x="22" y="44" width="60" height="4" rx="2" fill="#e5e7eb" />
                <rect x="22" y="54" width="50" height="4" rx="2" fill="#e5e7eb" />
                <circle cx="90" cy="35" r="12" fill="#ede9fe" />
                <path d="M86 35h8M90 31v8" stroke="#7C3AED" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
            {search ? (
              <><p className="text-gray-700 font-semibold mb-1">No results for &ldquo;{search}&rdquo;</p><p className="text-sm text-gray-400">Try a different search term</p></>
            ) : (
              <><p className="text-gray-700 font-semibold mb-1">No workflows yet</p><p className="text-sm text-gray-400 mb-6">Create your first flow to get started.</p>
                <button onClick={() => navigate('/flows/new')} className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white shadow-sm" style={{ background: 'linear-gradient(135deg, #7C3AED, #6d28d9)' }}>
                  Create your first flow
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {pageWorkflows.map((workflow) => (
                <WorkflowCard key={workflow.id} workflow={workflow} onClick={handleCardClick} onDuplicate={handleDuplicate} />
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-10">
                <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors" aria-label="Previous page">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" /></svg>
                  Prev
                </button>
                <span className="text-sm text-gray-500 px-2">Page <span className="font-semibold text-gray-800">{currentPage}</span> of <span className="font-semibold text-gray-800">{totalPages}</span></span>
                <button onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-gray-200 text-sm font-medium text-gray-600 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors" aria-label="Next page">
                  Next
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" /></svg>
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

export default WorkflowList
