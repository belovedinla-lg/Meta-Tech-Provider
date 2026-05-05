import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartx_auth_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (r) => r,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('smartx_auth_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const inboxService = {
  list: ({ status, assignedTo, page = 0, size = 50 } = {}) => {
    const params = new URLSearchParams()
    if (status) params.set('status', status)
    if (assignedTo) params.set('assignedTo', assignedTo)
    params.set('page', String(page))
    params.set('size', String(size))
    return api.get(`/api/v1/conversations?${params}`)
  },
  get:      (id)              => api.get(`/api/v1/conversations/${id}`),
  messages: (id, page = 0, size = 100) => api.get(`/api/v1/conversations/${id}/messages?page=${page}&size=${size}`),
  search:   (q, page = 0, size = 50)   => api.get(`/api/v1/conversations/search?q=${encodeURIComponent(q)}&page=${page}&size=${size}`),
  send:     (id, text)        => api.post(`/api/v1/conversations/${id}/messages`, { text }),
  sendTemplate: (id, templateName, languageCode, variables) =>
    api.post(`/api/v1/conversations/${id}/messages/template`, { templateName, languageCode, variables }),
  sendMedia: (id, file, caption) => {
    const form = new FormData()
    form.append('file', file)
    if (caption) form.append('caption', caption)
    return api.post(`/api/v1/conversations/${id}/messages/media`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
  },
  claim:    (id)              => api.post(`/api/v1/conversations/${id}/claim`),
  release:  (id)              => api.post(`/api/v1/conversations/${id}/release`),
  takeOver: (id)              => api.post(`/api/v1/conversations/${id}/take-over`),
}
