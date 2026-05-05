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

export const apiKeyService = {
  list:   (wabaId)        => api.get('/api/v1/api-keys', { params: { wabaId } }),
  issue:  (wabaId, name)  => api.post('/api/v1/api-keys', { wabaId, name }),
  revoke: (id)            => api.post(`/api/v1/api-keys/${id}/revoke`),
}
