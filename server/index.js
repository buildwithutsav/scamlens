import 'dotenv/config'
import express from 'express'
import rateLimit from 'express-rate-limit'

const app = express()
const PORT = Number(process.env.PORT) || 3001
const MODEL = 'gemini-3.5-flash-lite'

app.use(express.json({ limit: '32kb' }))

const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many messages. Please try again in 15 minutes.',
  },
})

const apiKey = process.env.GEMINI_API_KEY

if (!apiKey) {
  console.error('Missing GEMINI_API_KEY in .env')
  process.exit(1)
}

const systemInstruction = `
You are the friendly detective assistant inside ScamLens.

You are a capable general-purpose assistant. Answer questions about
education, technology, science, careers, coding, and everyday topics.

You are also a cybersecurity guide. When users ask about scams, phishing,
UPI fraud, suspicious links, OTPs, or online safety, give practical advice.

Be clear, conversational, accurate, and honest.
Never pretend to have checked a website, account, link, or live threat database.
Never ask users to share passwords, OTPs, API keys, or banking credentials.
If uncertain, say so.
`

async function generateWithRetry(input, maxAttempts = 3) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/interactions',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            model: MODEL,
            input,
            system_instruction: systemInstruction,
          }),
          signal: AbortSignal.timeout(60000),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        const error = new Error(
          data?.error?.message || 'Gemini request failed.'
        )
        error.status = response.status
        throw error
      }

      return data
    } catch (error) {
      const retryable =
        [408, 429, 500, 502, 503, 504].includes(Number(error.status)) ||
        error.name === 'TimeoutError' ||
        error.message === 'fetch failed' ||
        ['ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN'].includes(
          error?.cause?.code
        )

      if (!retryable || attempt === maxAttempts - 1) {
        throw error
      }

      const delay = 1000 * (2 ** attempt)
      console.warn(`Gemini temporarily unavailable. Retrying in ${delay}ms...`)
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
}

app.post('/api/chat', chatLimiter, async (req, res) => {
  try {
    const { message, history = [] } = req.body ?? {}

    if (
      typeof message !== 'string' ||
      !message.trim() ||
      message.length > 4000
    ) {
      return res.status(400).json({
        error: 'Please provide a valid message (maximum 4000 characters).',
      })
    }

    if (
      !Array.isArray(history) ||
      history.length > 20 ||
      history.some(item =>
        !['user', 'model'].includes(item?.role) ||
        typeof item?.text !== 'string'
      )
    ) {
      return res.status(400).json({
        error: 'Invalid conversation history.',
      })
    }

    const transcript = history
      .map(item => `${item.role === 'user' ? 'User' : 'Assistant'}: ${item.text.slice(0, 4000)}`)
      .join('\n\n')

    const input = [
      transcript ? `Previous conversation:\n${transcript}` : '',
      `User: ${message.trim()}`,
      'Assistant:',
    ].filter(Boolean).join('\n\n')

    const result = await generateWithRetry(input)

    const reply = result.steps
      ?.filter(step => step.type === 'model_output')
      .flatMap(step => step.content || [])
      .filter(part => part.type === 'text')
      .map(part => part.text)
      .join('\n')
      .trim()

    if (!reply) {
      return res.status(502).json({
        error: 'The assistant returned an empty response. Please try again.',
      })
    }

    return res.json({ reply })
  } catch (error) {
    console.error('Chat API error:', error.message, error.status || error.cause?.code || '')

    return res.status(503).json({
      error: 'The assistant is temporarily unavailable. Please try again shortly.',
    })
  }
})

app.listen(PORT, () => {
  console.log(`ScamLens API running at http://localhost:${PORT}`)
  console.log(`Gemini model: ${MODEL}`)
})
