import {
  buildUpstreamRequest,
  DEFAULT_ANTHROPIC_MODEL,
  extractReplyText,
  parseReplyJson,
  resolveProvider,
  type ProviderConfig,
} from './providers'

describe('resolveProvider', () => {
  it('defaults to Anthropic and still reads the old ANTHROPIC_API_KEY name', () => {
    expect(resolveProvider({ ANTHROPIC_API_KEY: 'k' })).toEqual({
      provider: 'anthropic',
      url: 'https://api.anthropic.com/v1/messages',
      apiKey: 'k',
      model: DEFAULT_ANTHROPIC_MODEL,
    })
  })

  it('builds the chat completions URL for an OpenAI-compatible server', () => {
    expect(
      resolveProvider({
        MODEL_PROVIDER: 'OpenAI',
        MODEL_API_URL: 'https://models.example.eu/v1/',
        MODEL: 'open-model',
      }),
    ).toEqual({
      provider: 'openai',
      url: 'https://models.example.eu/v1/chat/completions',
      apiKey: '',
      model: 'open-model',
    })
  })

  it.each([
    [{}, 'MODEL_API_KEY is not set'],
    [{ MODEL_PROVIDER: 'openai', MODEL: 'm' }, 'MODEL_API_URL is not set'],
    [{ MODEL_PROVIDER: 'openai', MODEL_API_URL: 'https://x.eu/v1' }, 'MODEL is not set'],
    [{ MODEL_PROVIDER: 'openai', MODEL_API_URL: 'not a url', MODEL: 'm' }, 'not a valid URL'],
    [{ MODEL_PROVIDER: 'openai', MODEL_API_URL: 'http://x.eu/v1', MODEL: 'm' }, 'must use https'],
    [{ MODEL_PROVIDER: 'other', MODEL_API_KEY: 'k' }, 'Unknown MODEL_PROVIDER'],
  ])('rejects %j', (env, reason) => {
    const result = resolveProvider(env)
    expect('error' in result && result.error).toContain(reason)
  })
})

describe('buildUpstreamRequest', () => {
  const anthropic: ProviderConfig = {
    provider: 'anthropic',
    url: 'https://api.anthropic.com/v1/messages',
    apiKey: 'secret',
    model: 'm',
  }
  const openai: ProviderConfig = {
    provider: 'openai',
    url: 'https://x.eu/v1/chat/completions',
    apiKey: '',
    model: 'm',
  }

  it('sends the system prompt separately to Anthropic', () => {
    const { init } = buildUpstreamRequest(anthropic, 'SYS', 'USER')
    expect(init.headers).toMatchObject({ 'x-api-key': 'secret' })
    expect(JSON.parse(init.body as string)).toMatchObject({
      system: 'SYS',
      messages: [{ role: 'user', content: 'USER' }],
    })
  })

  it('sends a system message and no auth header to a keyless OpenAI-compatible server', () => {
    const { url, init } = buildUpstreamRequest(openai, 'SYS', 'USER')
    expect(url).toBe('https://x.eu/v1/chat/completions')
    expect(init.headers).not.toHaveProperty('authorization')
    expect(JSON.parse(init.body as string)).toMatchObject({
      temperature: 0,
      messages: [
        { role: 'system', content: 'SYS' },
        { role: 'user', content: 'USER' },
      ],
    })
  })

  it('adds a bearer token when a key is set', () => {
    const { init } = buildUpstreamRequest({ ...openai, apiKey: 'k' }, 'SYS', 'USER')
    expect(init.headers).toMatchObject({ authorization: 'Bearer k' })
  })
})

describe('extractReplyText', () => {
  it.each([
    ['anthropic', { content: [{ type: 'thinking' }, { type: 'text', text: 'hi' }] }, 'hi'],
    ['anthropic', { content: 'oops' }, ''],
    ['openai', { choices: [{ message: { content: 'hi' } }] }, 'hi'],
    ['openai', { choices: [] }, ''],
    ['openai', null, ''],
  ] as const)('%s %j → %j', (provider, response, expected) => {
    expect(extractReplyText(provider, response)).toBe(expected)
  })
})

describe('parseReplyJson', () => {
  it.each([
    ['{"a":1}', { a: 1 }],
    ['Here you go:\n```json\n{"a":1}\n```', { a: 1 }],
    ['no json here', undefined],
    ['{broken', undefined],
    ['} reversed {', undefined],
  ])('%j → %j', (text, expected) => {
    expect(parseReplyJson(text)).toEqual(expected)
  })
})
