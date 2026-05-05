import { useState, useRef, useEffect, useCallback } from 'react'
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
    (e) => e.source === currentNodeId &&
      (handleId === null || e.sourceHandle === handleId || e.sourceHandle === null)
  )
  if (outgoing.length === 0) return null
  const edge = outgoing[0]
  return nodes.find((n) => n.id === edge.target) ?? null
}

function evaluateCondition(condition, userInput) {
  if (!condition) return true
  const lower = condition.toLowerCase()
  const input = (userInput || '').toLowerCase()
  if (lower.includes('contains')) {
    const match = lower.match(/contains\s+["']?([^"']+)["']?/)
    if (match) return input.includes(match[1].trim())
  }
  if (lower.includes('equals') || lower.includes('==')) {
    const match = lower.match(/(?:equals|==)\s+["']?([^"']+)["']?/)
    if (match) return input === match[1].trim()
  }
  return input.length > 0
}

/**
 * Convert a node to chat messages. No emojis — plain text only.
 */
function nodeToMessages(node) {
  const type = node.type
  const config = node.data?.config || {}

  switch (type) {
    case 'textMessageNode':
      return [{ type: 'bot', text: config.messageContent || node.data?.label || 'Hello' }]

    case 'buttonMessageNode': {
      const buttons = (config.buttons || []).filter(Boolean)
      return [{
        type: 'bot',
        text: config.messageContent || node.data?.label || 'Choose an option:',
        buttons,
        nodeId: node.id,
      }]
    }

    case 'mediaMessageNode':
      return [{
        type: 'bot',
        text: config.caption || 'Media attachment',
        isMedia: true,
        mediaUrl: config.mediaUrl,
      }]

    case 'listMessageNode': {
      const raw = config.items ?? ''
      const rows = String(raw).split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
      return [{
        type: 'bot',
        text: config.messageContent || 'Select an option:',
        buttons: rows,
        nodeId: node.id,
        isList: true,
      }]
    }

    case 'templateMessageNode':
      return [{ type: 'bot', text: `Template: ${config.templateName || 'Unknown'}` }]

    case 'productMessageNode':
      return [{ type: 'bot', text: `Product: ${config.productId || 'Unknown'}` }]

    case 'webhookTriggerNode':
      return [{ type: 'system', text: `Flow started — trigger: ${config.triggerType || 'KEYWORD_MATCH'}` }]

    case 'apiRequestNode':
      return [{
        type: 'bot',
        text: `API call: ${config.method || 'GET'} ${config.url || '...'}`,
        isApi: true,
        nodeId: node.id,
      }]

    case 'conditionNode':
      return [{
        type: 'bot',
        text: `Condition: ${config.condition || 'evaluating...'}`,
        isCondition: true,
        nodeId: node.id,
        condition: config.condition,
      }]

    case 'delayWaitNode':
      return [{ type: 'bot', text: `Waiting ${config.duration || '?'} ${config.unit || 'seconds'}...` }]

    case 'tagUserNode':
      return [{ type: 'bot', text: `Tag applied: ${config.tagName || 'unknown'}` }]

    case 'assignAgentNode':
      return [{ type: 'bot', text: `Assigned to agent: ${config.agentId || 'unknown'}` }]

    case 'askQuestionNode':
      return [{
        type: 'bot',
        text: config.questionText || 'What is your answer?',
        isQuestion: true,
        variableName: config.variableName,
        nodeId: node.id,
      }]

    case 'captureEmailPhoneNode':
      return [{
        type: 'bot',
        text: `Please provide your ${config.captureType || 'email'}:`,
        isCapture: true,
        nodeId: node.id,
      }]

    case 'locationPickerNode':
      return [{
        type: 'bot',
        text: config.promptMessage || 'Please share your location',
        isLocation: true,
        nodeId: node.id,
      }]

    default:
      return [{ type: 'bot', text: node.data?.label || 'Processing...' }]
  }
}

export default function ChatSimulator({ onClose }) {
  // Subscribe directly to live store state — updates instantly on any change
  const nodes = useWorkflowStore((s) => s.nodes)
  const edges = useWorkflowStore((s) => s.edges)

  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [currentNodeId, setCurrentNodeId] = useState(null)
  const [waitingForInput, setWaitingForInput] = useState(false)
  const [pendingConditionNodeId, setPendingConditionNodeId] = useState(null)
  const messagesEndRef = useRef(null)
  // Track nodes/edges snapshot used for current simulation run
  const nodesRef = useRef(nodes)
  const edgesRef = useRef(edges)

  useEffect(() => {
    nodesRef.current = nodes
    edgesRef.current = edges
  }, [nodes, edges])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const addMessage = useCallback((msg) => {
    setMessages((prev) => [...prev, { ...msg, time: new Date() }])
  }, [])

  const processNode = useCallback(async (node) => {
    if (!node) {
      addMessage({ type: 'system', text: 'Flow completed.' })
      return
    }

    setCurrentNodeId(node.id)
    const msgs = nodeToMessages(node)

    for (const msg of msgs) {
      if (msg.isApi) {
        addMessage({ type: 'bot', text: 'Calling API...' })
        await new Promise((r) => setTimeout(r, 800))
        addMessage({ type: 'bot', text: 'API response received: { "status": "ok" }' })
        const next = getNextNode(node.id, edgesRef.current, nodesRef.current)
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
    const next = getNextNode(node.id, edgesRef.current, nodesRef.current)
    if (next) {
      await new Promise((r) => setTimeout(r, 350))
      processNode(next)
    } else {
      addMessage({ type: 'system', text: 'Flow completed.' })
    }
  }, [addMessage])

  // Start simulation — runs once on mount
  useEffect(() => {
    const startNode = findStartNode(nodes)
    if (!startNode) {
      setMessages([{
        type: 'system',
        text: 'No nodes on canvas. Add nodes to test your flow.',
        time: new Date(),
      }])
      return
    }
    processNode(startNode)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  function handleRestart() {
    setMessages([])
    setInputText('')
    setCurrentNodeId(null)
    setWaitingForInput(false)
    setPendingConditionNodeId(null)
    const startNode = findStartNode(nodesRef.current)
    if (!startNode) {
      setMessages([{ type: 'system', text: 'No nodes on canvas.', time: new Date() }])
      return
    }
    processNode(startNode)
  }

  function handleSend() {
    const text = inputText.trim()
    if (!text) return

    addMessage({ type: 'user', text })
    setInputText('')
    setWaitingForInput(false)

    if (pendingConditionNodeId) {
      const condNode = nodesRef.current.find((n) => n.id === pendingConditionNodeId)
      const condition = condNode?.data?.config?.condition
      const result = evaluateCondition(condition, text)
      setPendingConditionNodeId(null)
      const next = getNextNode(pendingConditionNodeId, edgesRef.current, nodesRef.current, result ? 'true' : 'false')
        ?? getNextNode(pendingConditionNodeId, edgesRef.current, nodesRef.current)
      processNode(next)
      return
    }

    const next = getNextNode(currentNodeId, edgesRef.current, nodesRef.current)
    processNode(next)
  }

  function handleButtonClick(btn, nodeId) {
    addMessage({ type: 'user', text: btn })
    setWaitingForInput(false)
    const next = getNextNode(nodeId ?? currentNodeId, edgesRef.current, nodesRef.current)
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
      {/* Header */}
      <div className="flex items-center gap-3 px-4 py-3" style={{ background: '#075E54' }}>
        <div className="w-9 h-9 rounded-full bg-green-400 flex items-center justify-center text-white font-bold text-sm flex-shrink-0">
          B
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-white font-semibold text-sm">Business Bot</p>
          <p className="text-green-200 text-xs">Test Flow</p>
        </div>
        <div className="flex items-center gap-2 text-white/80">
          {/* Restart button */}
          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart flow"
            title="Restart flow"
            className="hover:text-white transition-colors p-1"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </button>
          <button onClick={onClose} aria-label="Close" className="hover:text-white transition-colors p-1">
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
                <span className="text-xs text-gray-500 bg-white/60 rounded-full px-3 py-1">
                  {msg.text}
                </span>
              </div>
            )}

            {msg.type === 'bot' && (
              <div className="flex flex-col items-start max-w-[85%]">
                <div className="bg-white rounded-lg rounded-tl-none px-3 py-2 shadow-sm w-full">
                  <p className="text-sm text-gray-800 whitespace-pre-wrap break-words">{msg.text}</p>

                  {/* Buttons (button message or list message) */}
                  {msg.buttons && msg.buttons.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {msg.buttons.map((btn, bi) => (
                        <button
                          key={bi}
                          type="button"
                          onClick={() => handleButtonClick(btn, msg.nodeId)}
                          className="w-full border border-teal-400 rounded-lg py-1.5 text-sm text-teal-600 font-medium hover:bg-teal-50 transition-colors"
                        >
                          {btn}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Media preview */}
                  {msg.isMedia && msg.mediaUrl && (
                    <div className="mt-2 rounded overflow-hidden bg-gray-100">
                      <img
                        src={msg.mediaUrl}
                        alt="media"
                        className="w-full max-h-40 object-cover"
                        onError={(e) => { e.target.style.display = 'none' }}
                      />
                    </div>
                  )}

                  <p className="text-[10px] text-gray-400 mt-1 text-right">{formatTime(msg.time)}</p>
                </div>
              </div>
            )}

            {msg.type === 'user' && (
              <div className="flex justify-end">
                <div
                  className="rounded-lg rounded-tr-none px-3 py-2 shadow-sm max-w-[85%]"
                  style={{ background: '#DCF8C6' }}
                >
                  <p className="text-sm text-gray-800">{msg.text}</p>
                  <p className="text-[10px] text-gray-400 mt-1 text-right">{formatTime(msg.time)}</p>
                </div>
              </div>
            )}
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="flex items-center gap-2 px-3 py-2 bg-gray-100 border-t border-gray-200">
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={waitingForInput ? 'Type your reply...' : 'Waiting for bot...'}
          disabled={!waitingForInput}
          aria-label="Type a message"
          className="flex-1 bg-white rounded-full px-4 py-2 text-sm focus:outline-none disabled:opacity-50 disabled:cursor-not-allowed"
        />
        <button
          type="button"
          onClick={handleSend}
          disabled={!inputText.trim() || !waitingForInput}
          aria-label="Send message"
          className="w-9 h-9 rounded-full flex items-center justify-center text-white transition-colors disabled:opacity-40"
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
