import axios from 'axios'

// Empty baseURL = relative URLs → Vite proxy forwards /api/* to http://localhost:8081
// In production, set VITE_API_BASE_URL to the backend origin
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
})

// Attach JWT on every request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartx_auth_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

// Handle 401 → clear token and redirect to login
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('smartx_auth_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export const workflowService = {
  getAll:        (wabaId) => api.get('/api/v1/workflows', { params: wabaId ? { wabaId } : {} }),
  getById:       (id)     => api.get(`/api/v1/workflows/${id}`),
  create:        (data)   => api.post('/api/v1/workflows', data),
  update:        (id, data) => api.put(`/api/v1/workflows/${id}`, data),
  updateStatus:  (id, isActive) => api.patch(`/api/v1/workflows/${id}/status`, { isActive }),
  delete:        (id)     => api.delete(`/api/v1/workflows/${id}`),
  duplicate:     (id)     => api.post(`/api/v1/workflows/${id}/duplicate`),
}
