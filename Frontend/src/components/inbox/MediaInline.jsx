import { useEffect, useState } from 'react'
import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

/**
 * Fetches `/api/v1/messages/{id}/media` with the JWT, turns the response into
 * a blob URL, and renders it inline based on the message type. The blob URL
 * is revoked on unmount to free memory.
 */
export default function MediaInline({ messageId, type, caption, filename }) {
  const [blobUrl, setBlobUrl] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mime, setMime] = useState(null)

  useEffect(() => {
    let cancelled = false
    let createdUrl = null

    const token = localStorage.getItem('smartx_auth_token')
    axios.get(`${BASE_URL}/api/v1/messages/${messageId}/media`, {
      responseType: 'blob',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      timeout: 60000,
    })
      .then((res) => {
        if (cancelled) return
        createdUrl = URL.createObjectURL(res.data)
        setBlobUrl(createdUrl)
        setMime(res.data.type || null)
      })
      .catch((e) => {
        if (cancelled) return
        const msg = e.response?.status === 404 ? 'Media unavailable'
                  : e.response?.status === 502 ? 'Meta link expired or download failed'
                  : e.message
        setError(msg)
      })
      .finally(() => { if (!cancelled) setLoading(false) })

    return () => {
      cancelled = true
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [messageId])

  if (loading) {
    return <div className="text-xs italic opacity-70">Loading {type?.toLowerCase() ?? 'media'}…</div>
  }
  if (error) {
    return <div className="text-xs italic opacity-70">⚠ {error}</div>
  }
  if (!blobUrl) {
    return <div className="text-xs italic opacity-70">[no media]</div>
  }

  if (type === 'IMAGE' || type === 'STICKER' || mime?.startsWith('image/')) {
    return (
      <div>
        <a href={blobUrl} target="_blank" rel="noopener noreferrer">
          <img src={blobUrl} alt={caption ?? 'image'} className="max-w-full max-h-80 rounded-md" />
        </a>
        {caption && <div className="mt-1 whitespace-pre-wrap break-words text-sm">{caption}</div>}
      </div>
    )
  }
  if (type === 'VIDEO' || mime?.startsWith('video/')) {
    return (
      <div>
        <video src={blobUrl} controls className="max-w-full max-h-80 rounded-md" />
        {caption && <div className="mt-1 whitespace-pre-wrap break-words text-sm">{caption}</div>}
      </div>
    )
  }
  if (type === 'AUDIO' || mime?.startsWith('audio/')) {
    return <audio src={blobUrl} controls className="max-w-full" />
  }
  // DOCUMENT or anything else: download link.
  return (
    <a
      href={blobUrl}
      download={filename || 'document'}
      className="inline-flex items-center gap-2 px-3 py-2 rounded-md bg-white/10 hover:bg-white/20 text-sm"
    >
      <span>📄</span>
      <span className="truncate">{filename || 'Open document'}</span>
    </a>
  )
}
