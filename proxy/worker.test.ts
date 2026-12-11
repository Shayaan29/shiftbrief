import worker, { type Env } from './worker'

const ORIGIN = 'https://app.example'
const BODY = {
  language: 'en',
  patient: { age: 70 },
  sources: [{ id: 'Observation/1', fact: 'pulse 92' }],
}
const DRAFT = {
  sections: [{ section: 'actions', sentences: [{ text: 'Recheck.', sources: ['Observation/1'] }] }],
}

let ipCounter = 0
function draftRequest(body: unknown = BODY): Request {
  // A fresh IP per request keeps the in-memory rate limiter out of the way.
  ipCounter += 1
  return new Request('https://proxy.example/', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'X-Forwarded-For': `10.0.0.${ipCounter}, 172.16.0.1` },
    body: JSON.stringify(body),
  })
}

function mockUpstream(reply: unknown, status = 200) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(new Response(JSON.stringify(reply), { status }))
}

afterEach(() => vi.restoreAllMocks())

describe('draft proxy', () => {
  it('relays a draft from an OpenAI-compatible EU endpoint', async () => {
    const upstream = mockUpstream({ choices: [{ message: { content: JSON.stringify(DRAFT) } }] })
    const env: Env = {
      ALLOWED_ORIGIN: ORIGIN,
      MODEL_PROVIDER: 'openai',
      MODEL_API_URL: 'https://models.example.eu/v1',
      MODEL: 'open-model',
    }
    const response = await worker.fetch(draftRequest(), env)
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(DRAFT)
    expect(upstream).toHaveBeenCalledWith(
      'https://models.example.eu/v1/chat/completions',
      expect.objectContaining({ method: 'POST' }),
    )
  })

  it('keeps working with the Anthropic setup from before', async () => {
    const upstream = mockUpstream({ content: [{ type: 'text', text: JSON.stringify(DRAFT) }] })
    const response = await worker.fetch(draftRequest(), {
      ALLOWED_ORIGIN: ORIGIN,
      ANTHROPIC_API_KEY: 'k',
    })
    expect(response.status).toBe(200)
    expect(upstream.mock.calls[0]?.[0]).toBe('https://api.anthropic.com/v1/messages')
  })

  it('reports a misconfigured proxy without calling a model or leaking the reason', async () => {
    const upstream = vi.spyOn(globalThis, 'fetch')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const response = await worker.fetch(draftRequest(), {
      ALLOWED_ORIGIN: ORIGIN,
      MODEL_PROVIDER: 'openai',
      MODEL: 'm',
    })
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ error: 'Proxy misconfigured' })
    expect(upstream).not.toHaveBeenCalled()
  })

  it.each([
    ['the model is down', () => mockUpstream({}, 503)],
    [
      'the network fails',
      () => vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('x')),
    ],
    ['the reply is not JSON', () => mockUpstream({ content: [{ type: 'text', text: 'sorry' }] })],
  ])('answers 502 when %s', async (_, arrange) => {
    arrange()
    const response = await worker.fetch(draftRequest(), {
      ALLOWED_ORIGIN: ORIGIN,
      MODEL_API_KEY: 'k',
    })
    expect(response.status).toBe(502)
  })

  it('still rejects other origins and malformed bodies before any model call', async () => {
    const upstream = vi.spyOn(globalThis, 'fetch')
    const env: Env = { ALLOWED_ORIGIN: 'https://other.example', MODEL_API_KEY: 'k' }
    expect((await worker.fetch(draftRequest(), env)).status).toBe(403)
    const bad = await worker.fetch(draftRequest({ language: 'fr' }), {
      ...env,
      ALLOWED_ORIGIN: ORIGIN,
    })
    expect(bad.status).toBe(400)
    expect(upstream).not.toHaveBeenCalled()
  })
})
