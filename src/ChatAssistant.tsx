import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  ArrowUp,
  MessageCircle,
  X,
  Sparkles,
  RotateCcw,
  ShieldCheck,
  LoaderCircle,
} from 'lucide-react'
import detective from './assets/detective.svg'
import './ChatAssistant.css'

type ChatMessage = {
  id: string
  role: 'assistant' | 'user'
  content: string
}

const suggestions = [
  'How can I identify a phishing message?',
  'Someone is asking for my OTP. What should I do?',
  'Explain UPI scams in simple words.',
]

function ChatAssistant() {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        "Hey, Detective! I'm your ScamLens assistant. Ask me anything—from everyday questions to suspicious messages. Let's figure things out together!",
    },
  ])

  const sendMessage = async (event?: FormEvent, suggested?: string) => {
    event?.preventDefault()

    const message = (suggested ?? input).trim()
    if (!message || loading) return

    setInput('')
    setError('')
    setMessages(previous => [
      ...previous,
      { id: crypto.randomUUID(), role: 'user', content: message },
    ])
    setLoading(true)

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message,
          history: messages
            .filter(item => item.id !== 'welcome')
            .slice(-20)
            .map(item => ({
              role: item.role === 'assistant' ? 'model' : 'user',
              text: item.content,
            })),
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'The assistant could not respond. Please try again.')
      }

      if (typeof data.reply !== 'string' || !data.reply.trim()) {
        throw new Error('The assistant returned an invalid response.')
      }

      setMessages(previous => [
        ...previous,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: data.reply,
        },
      ])
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not connect to the assistant. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  const startNewChat = () => {
    setError('')
    setInput('')
    setMessages([
      {
        id: 'welcome',
        role: 'assistant',
        content: "A fresh case file! What would you like to investigate or ask me?",
      },
    ])
  }

  return (
    <div className="assistant-widget">
      {open && (
        <section className="assistant-panel" aria-label="ScamLens AI assistant">
          <header className="assistant-header">
            <div className="assistant-identity">
              <div className="assistant-avatar">
                <img src={detective} alt="" />
              </div>
              <div>
                <strong>Your Detective</strong>
                <span><span className="assistant-status-dot" /> ScamLens Assistant</span>
              </div>
            </div>
            <div className="assistant-actions">
              <button onClick={startNewChat} aria-label="Start a new chat" title="New chat">
                <RotateCcw size={17} />
              </button>
              <button onClick={() => setOpen(false)} aria-label="Close assistant">
                <X size={20} />
              </button>
            </div>
          </header>

          <div className="assistant-context">
            <ShieldCheck size={15} />
            Your friendly guide to a safer digital world
          </div>

          <div className="assistant-messages" aria-live="polite">
            {messages.map(message => (
              <div
                key={message.id}
                className={`assistant-message assistant-message-${message.role}`}
              >
                {message.role === 'assistant' && (
                  <img className="message-mascot" src={detective} alt="" />
                )}
                <div className="message-bubble">{message.content}</div>
              </div>
            ))}

            {loading && (
              <div className="assistant-message assistant-message-assistant">
                <img className="message-mascot" src={detective} alt="" />
                <div className="message-bubble assistant-typing">
                  <LoaderCircle size={16} className="assistant-spinner" />
                  Thinking through the clues...
                </div>
              </div>
            )}

            {error && (
              <div className="assistant-error" role="alert">
                {error}
              </div>
            )}

            {messages.length === 1 && !loading && (
              <div className="assistant-suggestions">
                <span>TRY ASKING</span>
                {suggestions.map(suggestion => (
                  <button
                    key={suggestion}
                    onClick={() => sendMessage(undefined, suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          <form className="assistant-composer" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={event => setInput(event.target.value)}
              placeholder="Ask your detective anything..."
              aria-label="Your message"
              disabled={loading}
              maxLength={4000}
            />
            <button
              type="submit"
              disabled={!input.trim() || loading}
              aria-label="Send message"
            >
              <ArrowUp size={19} />
            </button>
          </form>
          <p className="assistant-disclaimer">
            AI can make mistakes. Verify important information.
          </p>
        </section>
      )}

      <button
        className={`assistant-launcher ${open ? 'assistant-launcher-open' : ''}`}
        onClick={() => setOpen(previous => !previous)}
        aria-label={open ? 'Close detective assistant' : 'Chat with your detective'}
      >
        {open ? <X size={23} /> : (
          <>
            <img src={detective} alt="" />
            <span className="assistant-launcher-sparkle"><Sparkles size={13} /></span>
          </>
        )}
      </button>

      {!open && (
        <div className="assistant-launcher-label">
          <MessageCircle size={14} />
          Ask your detective
        </div>
      )}
    </div>
  )
}

export default ChatAssistant
