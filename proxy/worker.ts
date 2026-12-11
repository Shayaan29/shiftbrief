/**
 * ShiftBrief draft proxy. A standard fetch handler, so it runs on Cloudflare Workers or any
 * other runtime with the web fetch API (Deno, Bun, workerd), including EU-hosted ones.
 *
 * The browser never sees the API key. This worker:
 * - accepts only POST from ALLOWED_ORIGIN, with a small JSON body,
 * - rate-limits each client IP (per isolate; use the platform's rate limiting in production),
 * - asks the model for JSON that cites the given source IDs, and
 * - returns that JSON unchanged. The app validates it again and runs its own guard, so a bad
 *   or invented answer is dropped in the browser even if this worker is wrong.
 *
 * Model (see proxy/providers.ts and ADR 0006):
 * - Default: Anthropic. Set the secret MODEL_API_KEY (ANTHROPIC_API_KEY also works) and
 *   optionally MODEL.
 * - EU or self-hosted: set MODEL_PROVIDER=openai, MODEL_API_URL to an OpenAI-compatible base
 *   URL (https only), MODEL, and MODEL_API_KEY if the server needs one.
 *
 * Deploy on Cloudflare: `npx wrangler deploy proxy/worker.ts --name shiftbrief-draft`, then set
 * the vars above and ALLOWED_ORIGIN. Build the app with VITE_DRAFT_API_URL set to the worker URL.
 */

import {
  buildUpstreamRequest,
  extractReplyText,
  parseReplyJson,
  resolveProvider,
  type ProviderEnv,
} from './providers.ts'

export interface Env extends ProviderEnv {
  ALLOWED_ORIGIN: string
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

    const ip =
      request.headers.get('CF-Connecting-IP') ??
      request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
      'unknown'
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

    const config = resolveProvider(env)
    // The reason goes to the worker log only; the browser gets a generic message.
    if ('error' in config) {
      console.error(`Draft proxy misconfigured: ${config.error}`)
      return json({ error: 'Proxy misconfigured' }, 500, headers)
    }

    const { url, init } = buildUpstreamRequest(config, SYSTEM_PROMPT, JSON.stringify(body))
    let result: unknown
    try {
      const upstream = await fetch(url, init)
      if (!upstream.ok) return json({ error: 'Model request failed' }, 502, headers)
      result = await upstream.json()
    } catch {
      return json({ error: 'Model request failed' }, 502, headers)
    }

    const draft = parseReplyJson(extractReplyText(config.provider, result))
    if (draft === undefined) return json({ error: 'Model did not return JSON' }, 502, headers)
    return json(draft, 200, headers)
  },
}
