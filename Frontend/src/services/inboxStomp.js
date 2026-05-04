import { Client } from '@stomp/stompjs'
import SockJS from 'sockjs-client/dist/sockjs.min.js'

// Vite proxies /ws → backend
const WS_PATH = '/ws'

/**
 * Open a single STOMP client over SockJS, authenticated with the current JWT.
 * Subscriptions are scoped per call site; clients call subscribe() and dispose
 * via the returned unsubscribe function.
 */
export function createInboxClient() {
  const token = localStorage.getItem('smartx_auth_token')
  const client = new Client({
    webSocketFactory: () => new SockJS(WS_PATH),
    reconnectDelay: 3000,
    connectHeaders: token ? { Authorization: `Bearer ${token}` } : {},
    debug: () => {}, // silence default console spam; flip to console.log if needed
  })
  client.activate()
  return {
    subscribe(destination, handler) {
      let sub
      const attach = () => { sub = client.subscribe(destination, (frame) => {
        try { handler(JSON.parse(frame.body)) } catch { handler(frame.body) }
      }) }
      if (client.connected) attach()
      else client.onConnect = () => { attach() }
      return () => { try { sub?.unsubscribe() } catch { /* ignore */ } }
    },
    publish(destination, body = {}) {
      if (!client.connected) return false
      try {
        client.publish({ destination, body: typeof body === 'string' ? body : JSON.stringify(body) })
        return true
      } catch { return false }
    },
    close() {
      try { client.deactivate() } catch { /* ignore */ }
    },
  }
}
