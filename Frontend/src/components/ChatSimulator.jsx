import { useState, useRef, useEffect } from 'react'
import useWorkflowStore from '../store/workflowStore'

function formatTime(date) {
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
}

function findStartNode(nodes) {
  return nodes.find(
    (n) => n.data?.isTrigger || n.type === 'webhookTriggerNode' || n.type === 'startNode'
  ) ?? nodes[0] ?? null
}

function getNextNode(currentNodeId, edges, nodes, handleId = null) {
  const outgoing = edges.filter(
    (e) => e.source === currentNodeId && (handleId === null || e.sourceHandle === handleId || e.sourceHandle === null)
  )
  if (outgoing.length === 0) return null
  const edge = outgoing[0]
  return nodes.find((n) => n.id === edge.target) ?? null
}

function evaluateCondition(condition, userInput) {
  if (!condition) return true
  const lower = condition.toLowerCase()
  const input = (userInput || '').toLowerCase()
  if (lower.includes('equals')) {
    const match = lower.match(/equals\s+["']?([^"']+)["']?/)
    if (match) return input === match[1].trim()
  }
  if (lower.includes('contains')) {
    const match = lower.match(/contains\s+["']?([^"']+)["']?/)
    if (match) return input.includes(match[1].trim())
  }
  return input.length > 0
}

function nodeToMessages(node) {
  const type = node.type
  const config = node.data?.config || {}

  if (type === 'textMessageNode') {
    return [{ type: 'bot', text: config.messageContent || node.data?.label || 'Hello!' }]
  }
  if (type === 'buttonMessageNode') {
    const buttons = config.buttons || []
    return [{ type: 'bot', text: config.messageContent || node.data?.label || 'Choose an option:', buttons }]
  }
  if (type === 'mediaMessageNode') {
    return [{ type: 'bot', text: config.caption || '📎 Media attachment', isMedia: true, mediaUrl: config.mediaUrl }]
  }
  if (type === 'listMessageNode') {
    const items = (config.listItems || []).map((i) => i.title || i).join(', ')
    return [{ type: 'bot', text: `📋 List: ${items || 'No items'}` }]
  }
  if (type === 'templateMessageNode') {
    return [{ type: 'bot', text: `📄 Template: ${config.templateName || 'Unknown'}` }]
  }
  if (type === 'productMessageNode') {
    return [{ type: 'bot', text: `🛍️ Product: ${config.productId || 'Unknown'}` }]
  }
  if (type === 'webhookTriggerNode') {
    return [{ type: 'bot', text: `⚡ Webhook triggered: ${config.eventType || 'event'}` }]
  }
  if (type === 'apiRequestNode') {
    return [{ type: 'bot', text: `🌐 Calling API: ${config.method || 'GET'} ${config.url || '...'}`, isApi: true }]
  }
  if (type === 'conditionNode') {
    return [{ type: 'bot', text: `🔀 Evaluating: ${config.condition || 'condition...'}`, isCondition: true, nodeId: node.id, condition: config.condition }]
  }
  if (type === 'delayWaitNode') {
    return [{ type: 'bot', text: `⏱️ Waiting ${config.duration || '?'} ${config.unit || 'seconds'}...` }]
  }
  if (type === 'tagUserNode') {
    return [{ type: 'bot', text: `🏷️ Tagged as: ${config.tagName || 'unknown'}` }]
  }
  if (type === 'assignAgentNode') {
    return [{ type: 'bot', text: `👤 Assigned to agent: ${config.agentId || 'unknown'}` }]
  }
  if (type === 'askQuestionNode') {
    return [{ type: 'bot', text: config.questionText || 'What is your answer?', isQuestion: true, variableName: config.variableName }]
  }
  if (type === 'captureEmailPhoneNode') {
    return [{ type: 'bot', text: `Please provide your ${config.captureType || 'email'}:`, isCapture: true }]
  }
  if (type === 'locationPickerNode') {
    return [{ type: 'bot', text: config.promptMessage || 'Please share your location 📍', isLocation: true }]
  }
  return [{ type: 'bot', text: node.data?.label || 'Processing...' }]
}

export default function ChatSimulator({ onClose }) {
  const nodes = useWorkflowStore((s) => s.nodes)
  const edges = useWorkflowStore((s) => s.edges)

  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [currentNodeId, setCurrentNodeId] = useState(null)
  const [waitingForInput, setWaitingForInput] = useState(false)
  const [pendingConditionNodeId, setPendingConditionNodeId] = useState(null)
  const messagesEndRef = useRef(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  useEffect(() => {
    // Start simulation
    const startNode = findStartNode(nodes)
    if (!startNode) {
      setMessages([{ type: 'system', text: 'No nodes on canvas. Add nodes to test your flow.', time: new Date() }])
      return
    }
    processNode(startNode)
  }, [])

  function addMessage(msg) {
    setMessages((prev) => [...prev, { ...msg, time: new Date() }])
  }

  async function processNode(node) {
    if (!node) {
      addMessage({ type: 'system', text: '✅ Flow completed.' })
      return
    }

    setCurrentNodeId(node.id)
    const msgs = nodeToMessages(node)

    for (const msg of msgs) {
      if (msg.isApi) {
        addMessage({ type: 'bot', text: '🌐 Calling API...', time: new Date() })
        await new Promise((r) => setTimeout(r, 1000))
        addMessage({ type: 'bot', text: '✅ API response received: { "status": "ok" }' })
        const next = getNextNode(node.id, edges, nodes)
        processNode(next)
        return
      }

      if (msg.isCondition) {
        addMessage({ ...msg })
        setWaitingForInput(true)
        setPendingConditionNodeId(node.id)
        return
      }

      if (msg.isQuestion || msg.isCapture || msg.isLocation) {
        addMessage({ ...msg })
        setWaitingForInput(true)
        return
      }

      addMessage({ ...msg })
    }

    // Auto-advance for non-interactive nodes
    const next = getNextNode(node.id, edges, nodes)
    if (next) {
      await new Promise((r) => setTimeout(r, 400))
      processNode(next)
    } else {
      addMessage({ type: 'system', text: '✅ Flow completed.' })
    }
  }

  function handleSend() {
    const text = inputText.trim()
    if (!text) return

    addMessage({ type: 'user', text })
    setInputText('')
    setWaitingForInput(false)

    if (pendingConditionNodeId) {
      const condNode = nodes.find((n) => n.id === pendingConditionNodeId)
      const condition = condNode?.data?.config?.condition
      const result = evaluateCondition(condition, text)
      setPendingConditionNodeId(null)
      const next = getNextNode(pendingConditionNodeId, edges, nodes, result ? 'true' : 'false')
        ?? getNextNode(pendingConditionNodeId, edges, nodes)
      processNode(next)
      return
    }

    // For question/capture nodes, just advance
    const next = getNextNode(currentNodeId, edges, nodes)
    processNode(next)
  }

  function handleButtonClick(btn, nodeId) {
    addMessage({ type: 'user', text: btn })
    setWaitingForInput(false)
    const next = getNextNode(nodeId, edges, nodes)
    processNode(next)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }

  return (
    <div
      className="absolute top-0 left-0 h-full flex flex-col shadow-2xl z-20 rounded-r-2xl overflow-hidden"
      style={{ width: 380, background: '#ECE5DD' }}
    >
      {/* WhatsApp-style header */}
      <div className="flex items-center gap-3 px-4 py-3" style={{ background: '#075E54' }}>
        <div className="w-9 h-9 rounded-full bg-green-400 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
          B
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-sm">Business Bot</p>
          <p className="text-green-200 text-xs">Online</p>
        </div>
        <div className="flex items-center gap-3 text-white/80">
          <button aria-label="Video call" className="hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.069A1 1 0 0121 8.82v6.36a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
          </button>
          <button aria-label="Voice call" className="hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
            </svg>
          </button>
          <button aria-label="Menu" className="hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z" />
            </svg>
          </button>
          <button onClick={onClose} aria-label="Close chat simulator" className="hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
        {messages.map((msg, i) => (
          <div key={i}>
            {msg.type === 'system' && (
              <div className="flex justify-center">
                <span className="text-xs text-gray-500 bg-white/60 rounded-full px-3 py-1">{msg.text}</span>
              </div>
            )}
            {msg.type === 'bot' && (
              <div className="flex flex-col items-start max-w-[85%]">
                <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 shadow-sm">
                  <p className="text-sm text-gray-800 whitespace-pre-wrap">{msg.text}</p>
                  {msg.buttons && msg.buttons.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {msg.buttons.map((btn, bi) => (
                        <button
                          key={bi}
                          type="button"
                          onClick={() => handleButtonClick(btn, currentNodeId)}
                          className="w-full border border-teal-400 rounded-lg py-1.5 text-sm text-teal-600 font-medium hover:bg-teal-50 transition-colors"
                        >
                          {btn}
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="text-[10px] text-gray-400 mt-1 text-right">{formatTime(msg.time)}</p>
                </div>
              </div>
            )}
            {msg.type === 'user' && (
              <div className="flex justify-end">
                <div className="rounded-lg rounded-tr-none px-3 py-2 shadow-sm max-w-[85%]" style={{ background: '#DCF8C6' }}>
                  <p className="text-sm text-gray-800">{msg.text}</p>
                  <p className="text-[10px] text-gray-400 mt-1 text-right">{formatTime(msg.time)}</p>
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input area */}
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 border-t border-gray-200">
        <button aria-label="Emoji" className="text-gray-500 hover:text-gray-700 p-1">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M14.828 14.828a4 4 0 01-5.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </button>
        <button aria-label="Attach" className="text-gray-500 hover:text-gray-700 p-1">
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
          </svg>
        </button>
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a message"
          disabled={!waitingForInput}
          aria-label="Type a message"
          className="flex-1 bg-white rounded-full px-4 py-2 text-sm focus:outline-none disabled:opacity-50"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={!inputText.trim() || !waitingForInput}
          aria-label="Send message"
          className="w-9 h-9 rounded-full flex items-center justify-center text-white transition-colors disabled:opacity-50"
          style={{ background: '#25D366' }}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
          </svg>
        </button>
      </div>
    </div>
  )
}
