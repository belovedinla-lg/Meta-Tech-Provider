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

export const authService = {
  setInitialPassword: (token, password, displayName) =>
    api.post('/api/v1/auth/set-initial-password', { token, password, displayName }),
  forgotPassword: (email) =>
    api.post('/api/v1/auth/forgot-password', { email }),
  resetPassword: (token, password) =>
    api.post('/api/v1/auth/reset-password', { token, password }),
  me: () => api.get('/api/v1/auth/me'),
}
