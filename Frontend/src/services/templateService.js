import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 30000,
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

export const templateService = {
  list:    (wabaId) => api.get('/api/v1/templates', { params: { wabaId } }),
  create:  (payload) => api.post('/api/v1/templates', payload),
  remove:  (id) => api.delete(`/api/v1/templates/${id}`),
  refresh: (wabaId) => api.post('/api/v1/templates/refresh', null, { params: { wabaId } }),
  uploadHeaderMedia: (wabaId, file) => {
    const form = new FormData()
    form.append('wabaId', wabaId)
    form.append('file', file)
    return api.post('/api/v1/templates/upload-header-media', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
  },
}
