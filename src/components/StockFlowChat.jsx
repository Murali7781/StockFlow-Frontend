import { useCallback, useEffect, useRef, useState } from 'react'
import api, { getErrorMessage } from '../api'
import Icon from './Icon'

const suggestions = [
  'What should I set up first?',
  'How do I receive an order?',
  'Where can I see low-stock items?',
]
const messageTime = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' })

export default function StockFlowChat() {
  const [open, setOpen] = useState(false)
  const [status, setStatus] = useState(null)
  const [checkingStatus, setCheckingStatus] = useState(false)
  const [statusRetry, setStatusRetry] = useState(0)
  const [question, setQuestion] = useState('')
  const [consent, setConsent] = useState(false)
  const [includeInventory, setIncludeInventory] = useState(false)
  const [privacyMenuOpen, setPrivacyMenuOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [speaking, setSpeaking] = useState(false)
  const messageListRef = useRef(null)
  const questionRef = useRef(null)

  const latestReply = [...messages].reverse().find((message) => message.role === 'assistant')
  const canReadReplies = typeof window !== 'undefined' && 'speechSynthesis' in window
  const closeChat = useCallback(() => {
    setOpen(false)
    if (canReadReplies) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
    }
  }, [canReadReplies])

  useEffect(() => {
    if (!open) return undefined
    let active = true
    api.get('/assistant/status').then(({ data }) => {
      if (active) {
        setStatus(data.data)
        setError('')
      }
    }).catch((requestError) => {
      if (active) setError(getErrorMessage(requestError))
    }).finally(() => {
      if (active) setCheckingStatus(false)
    })
    return () => { active = false }
  }, [open, statusRetry])

  useEffect(() => {
    if (open && messages.length > 0) {
      messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, loading, open])

  useEffect(() => {
    if (open) questionRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        if (privacyMenuOpen) setPrivacyMenuOpen(false)
        else closeChat()
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [closeChat, open, privacyMenuOpen])

  useEffect(() => () => {
    if (canReadReplies) window.speechSynthesis.cancel()
  }, [canReadReplies])

  async function ask(event) {
    event.preventDefault()
    const userMessage = question.trim()
    if (!userMessage || loading || !consent) return

    setLoading(true)
    setError('')
    const conversation = [...messages.slice(-10), { role: 'user', content: userMessage }]
      .map(({ role, content }) => ({ role, content }))
    try {
      const { data } = await api.post('/assistant/ask', {
        messages: conversation,
        consent,
        includeInventory,
      })
      setMessages([
        ...messages,
        { role: 'user', content: userMessage, sentAt: new Date() },
        { role: 'assistant', content: data.data.answer, sentAt: new Date() },
      ])
      setQuestion('')
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }

  function startNewChat() {
    setMessages([])
    setError('')
    setPrivacyMenuOpen(false)
    if (canReadReplies) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
    }
    questionRef.current?.focus()
  }

  function readLatestReply() {
    if (!canReadReplies || !latestReply) return
    if (speaking) {
      window.speechSynthesis.cancel()
      setSpeaking(false)
      return
    }
    const utterance = new SpeechSynthesisUtterance(latestReply.content)
    utterance.onend = () => setSpeaking(false)
    utterance.onerror = () => setSpeaking(false)
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(utterance)
    setSpeaking(true)
  }

  return (
    <div className="stockflow-chat">
      {open && <section className="stockflow-chat-panel" role="dialog" aria-label="StockFlow Guide chat">
        <header className="stockflow-chat-header">
          <span className="stockflow-chat-avatar"><Icon name="assistant" size={18} /></span>
          <div className="stockflow-chat-title">
            <strong>StockFlow Guide</strong>
            <span>{checkingStatus ? 'Connecting…' : status?.enabled ? 'Your StockFlow guide' : status ? 'AI setup required' : error ? 'Could not connect' : 'Your StockFlow guide'}</span>
          </div>
          <button
            type="button"
            className="stockflow-chat-icon-button"
            aria-label="Start a new chat"
            title="Start a new chat"
            onClick={startNewChat}
          >
            <Icon name="refresh" size={17} />
          </button>
          <button
            type="button"
            className="stockflow-chat-icon-button"
            aria-label={speaking ? 'Stop reading reply' : 'Read latest reply aloud'}
            title={speaking ? 'Stop reading' : 'Read latest reply'}
            disabled={!latestReply || !canReadReplies}
            onClick={readLatestReply}
          >
            <Icon name={speaking ? 'stop' : 'volume'} size={17} />
          </button>
          <button type="button" className="stockflow-chat-close" aria-label="Close chat" onClick={closeChat}>
            <Icon name="close" size={17} />
          </button>
        </header>

        <aside className="stockflow-chat-privacy">
          <strong>Your privacy matters</strong>
          <p>When AI is enabled in Chat settings, messages are sent to OpenAI for replies. StockFlow doesn’t save this chat. Don’t share passwords or API keys.</p>
        </aside>

        <div className="stockflow-chat-messages" ref={messageListRef} aria-live="polite">
          <div className="stockflow-chat-time">Today · {messageTime.format(new Date())}</div>
          {messages.length === 0 && <>
            <article className="assistant-message assistant-message-guide" aria-label="StockFlow Guide says">
              <p>Hi there! How can I help you with StockFlow today?</p>
            </article>
            <div className="stockflow-chat-suggestions" aria-label="Suggested questions">
              {suggestions.map((suggestion) => <button
                key={suggestion}
                type="button"
                className="stockflow-chat-suggestion"
                onClick={() => {
                  setQuestion(suggestion)
                  questionRef.current?.focus()
                }}
              >
                {suggestion}
              </button>)}
            </div>
          </>}
          {messages.map((message, index) => <article
            className={`assistant-message${message.role === 'user' ? ' assistant-message-user' : ' assistant-message-guide'}`}
            key={`${index}-${message.role}`}
            aria-label={message.role === 'user' ? 'You said' : 'StockFlow Guide replied'}
          >
            <p>{message.content}</p>
            <time dateTime={message.sentAt.toISOString()}>{messageTime.format(message.sentAt)}</time>
          </article>)}
          {loading && <article className="assistant-message assistant-message-guide" role="status">
            <p>Thinking…</p>
          </article>}
        </div>

        {status?.enabled === false && <div className="stockflow-chat-notice" role="status">
          {status.configuration === 'missing_api_key'
            ? 'The guide is offline. Ask your administrator to configure AI on the server.'
            : 'AI replies are turned off. Ask your administrator to enable the guide on the server.'}
        </div>}
        {error && <div className="stockflow-chat-error" role="alert">
          <span>{error}</span>
          {!status && <button type="button" className="text-button" onClick={() => {
            setCheckingStatus(true)
            setError('')
            setStatusRetry((attempt) => attempt + 1)
          }}>Retry</button>}
        </div>}

        <form className="stockflow-chat-form" onSubmit={ask}>
          <label className="sr-only" htmlFor="stockflow-chat-question">Message StockFlow Guide</label>
          <div className="stockflow-chat-privacy-menu" id="stockflow-chat-privacy-menu" hidden={!privacyMenuOpen}>
            <strong>Chat settings</strong>
            <label className="stockflow-chat-option">
              <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
              <span>Allow my messages to be sent to OpenAI for replies</span>
            </label>
            <label className="stockflow-chat-option">
              <input type="checkbox" checked={includeInventory} onChange={(event) => setIncludeInventory(event.target.checked)} />
              <span>Include a limited stock summary (optional)</span>
            </label>
            <p>Stock details are only shared when selected. The summary is limited to this workspace.</p>
          </div>
          <button
            type="button"
            className={`stockflow-chat-menu-button${privacyMenuOpen ? ' stockflow-chat-menu-button-active' : ''}`}
            aria-label="Open chat privacy settings"
            aria-expanded={privacyMenuOpen}
            aria-controls="stockflow-chat-privacy-menu"
            onClick={() => setPrivacyMenuOpen((value) => !value)}
          >
            <Icon name="menu" size={18} />
          </button>
          <textarea
            ref={questionRef}
            id="stockflow-chat-question"
            rows="1"
            maxLength="1500"
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
            }}
            placeholder="Ask anything about StockFlow"
            required
          />
          <button
            className="stockflow-chat-send"
            type="submit"
            aria-label="Send message"
            disabled={!status?.enabled || !consent || !question.trim() || loading}
          >
            <Icon name="send" size={18} />
          </button>
        </form>
      </section>}

      <button
        type="button"
        className={`stockflow-chat-launcher${open ? ' stockflow-chat-launcher-open' : ''}`}
        aria-label={open ? 'Close StockFlow Guide' : 'Chat with StockFlow Guide'}
        aria-expanded={open}
        onClick={() => {
          if (!open) {
            setCheckingStatus(true)
            setStatus(null)
            setOpen(true)
          } else {
            closeChat()
          }
        }}
      >
        <Icon name={open ? 'close' : 'assistant'} size={20} />
        <span>{open ? 'Close' : 'Ask StockFlow'}</span>
      </button>
    </div>
  )
}
