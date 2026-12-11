/**
 * ShiftBrief draft proxy (Cloudflare Worker).
 *
 * The browser never sees the API key. This worker:
 * - accepts only POST from ALLOWED_ORIGIN, with a small JSON body,
 * - rate-limits each client IP (per isolate; use a Cloudflare rate-limiting rule in production),
 * - asks the model for JSON that cites the given source IDs, and
 * - returns that JSON unchanged. The app validates it again and runs its own guard, so a bad
 *   or invented answer is dropped in the browser even if this worker is wrong.
 *
 * Deploy: `npx wrangler deploy proxy/worker.ts --name shiftbrief-draft`, then set the secret
 * ANTHROPIC_API_KEY and the vars ALLOWED_ORIGIN and (optionally) MODEL. Build the app with
 * VITE_DRAFT_API_URL set to the worker URL.
 */

interface Env {
  ANTHROPIC_API_KEY: string
  ALLOWED_ORIGIN: string
  MODEL?: string
}

interface DraftRequest {
  language: 'de' | 'en'
  patient: { age?: number; sex?: string; reason?: string; onSpo2Scale2?: boolean }
  sources: Array<{ id: string; fact: string }>
}

const MAX_BODY_BYTES = 16_000
const WINDOW_MS = 60_000
const MAX_PER_WINDOW = 10
const hits = new Map<string, number[]>()

function rateLimited(ip: string, now: number): boolean {
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS)
  recent.push(now)
  hits.set(ip, recent)
  return recent.length > MAX_PER_WINDOW
}

function isDraftRequest(v: unknown): v is DraftRequest {
  const r = v as DraftRequest
  return (
    typeof r === 'object' &&
    r !== null &&
    (r.language === 'de' || r.language === 'en') &&
    typeof r.patient === 'object' &&
    Array.isArray(r.sources) &&
    r.sources.length <= 300 &&
    r.sources.every((s) => typeof s.id === 'string' && typeof s.fact === 'string')
  )
}

const SYSTEM_PROMPT = `You draft I-PASS nursing handover notes from structured hospital data.
Rules:
- Use ONLY the facts in "sources". Never add a diagnosis, value, dose or time that is not there.
- Every sentence must cite one or more source ids from the list, exactly as given.
- Copy numbers and times exactly as they appear in the cited facts.
- Write short, plain sentences in the requested language. No names.
- Reply with JSON only, no prose, matching:
{"suggestedSeverity":"stable"|"watcher"|"unstable","sections":[{"section":"illnessSeverity"|"patientSummary"|"actions"|"situationAwareness","sentences":[{"text":string,"sources":[string]}]}]}`

function cors(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

function json(body: unknown, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? ''
    if (origin !== env.ALLOWED_ORIGIN) return new Response('Forbidden', { status: 403 })
    const headers = cors(origin)
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
    if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, headers)

    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
    if (rateLimited(ip, Date.now())) return json({ error: 'Too many requests' }, 429, headers)

    const raw = await request.text()
    if (raw.length > MAX_BODY_BYTES) return json({ error: 'Request too large' }, 413, headers)
    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return json({ error: 'Invalid JSON' }, 400, headers)
    }
    if (!isDraftRequest(body)) return json({ error: 'Invalid request' }, 400, headers)

    const upstream = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: env.MODEL ?? 'claude-sonnet-5-5',
        max_tokens: 1500,
        system: SYSTEM_PROMPT,
        messages: [{ role: 'user', content: JSON.stringify(body) }],
      }),
    })
    if (!upstream.ok) return json({ error: 'Model request failed' }, 502, headers)

    const result = (await upstream.json()) as { content?: Array<{ type: string; text?: string }> }
    const text = result.content?.find((c) => c.type === 'text')?.text ?? ''
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    try {
      return json(JSON.parse(text.slice(start, end + 1)), 200, headers)
    } catch {
      return json({ error: 'Model did not return JSON' }, 502, headers)
    }
  },
}
