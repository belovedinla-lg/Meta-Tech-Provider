import axios from 'axios'

const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

const api = axios.create({
  baseURL: BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 10000,
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('smartx_auth_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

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

export const adminService = {
  listCustomers: (page = 0, size = 20) =>
    api.get(`/api/v1/admin/customers?page=${page}&size=${size}&sort=createdAt,desc`),
  createCustomer: (businessName, ownerEmail) =>
    api.post('/api/v1/admin/customers', { businessName, ownerEmail }),
  inviteOwner: (wabaId, email) =>
    api.post(`/api/v1/admin/customers/${wabaId}/invite-owner`, { email }),
  resubscribeWebhook: (wabaId) =>
    api.post(`/api/v1/admin/customers/${wabaId}/resubscribe-webhook`),
  refreshBusinessName: (wabaId) =>
    api.post(`/api/v1/admin/customers/${wabaId}/refresh-business-name`),
  impersonate: (wabaId) =>
    api.post(`/api/v1/admin/customers/${wabaId}/impersonate`),
  stopImpersonation: (eventId) =>
    api.post(`/api/v1/admin/impersonations/${eventId}/stop`),
  listImpersonations: () =>
    api.get('/api/v1/admin/impersonations'),
  sendTestEmail: (to) =>
    api.post('/api/v1/admin/test-email', { to }),
  getEmailSettings: () =>
    api.get('/api/v1/admin/email-settings'),
  updateEmailSettings: (payload) =>
    api.put('/api/v1/admin/email-settings', payload),
}
