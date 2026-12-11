/**
 * Model providers for the draft proxy. Each one turns the same system prompt and request body
 * into an upstream HTTP call and reads the reply text back. The proxy never trusts the reply:
 * the app validates it with Zod and runs the citation guard on it.
 *
 * - anthropic: the Anthropic Messages API (default, so existing deployments keep working).
 * - openai: any OpenAI-compatible /chat/completions endpoint, e.g. a self-hosted open model
 *   (vLLM, NVIDIA NIM) or a model-serving offer in an EU cloud. See ADR 0006.
 */

export type ProviderName = 'anthropic' | 'openai'

export interface ProviderEnv {
  MODEL_PROVIDER?: string
  /** Base URL of an OpenAI-compatible API, e.g. https://models.example.eu/v1. Required for openai. */
  MODEL_API_URL?: string
  MODEL_API_KEY?: string
  /** Older name for the key, still read for the anthropic provider. */
  ANTHROPIC_API_KEY?: string
  MODEL?: string
}

export interface ProviderConfig {
  provider: ProviderName
  url: string
  apiKey: string
  model: string
}

export const DEFAULT_ANTHROPIC_MODEL = 'claude-sonnet-5-5'
const MAX_TOKENS = 1500

/** Reads the provider settings, or returns a reason the worker is misconfigured. */
export function resolveProvider(env: ProviderEnv): ProviderConfig | { error: string } {
  const provider = (env.MODEL_PROVIDER ?? 'anthropic').toLowerCase()
  if (provider === 'anthropic') {
    const apiKey = env.MODEL_API_KEY ?? env.ANTHROPIC_API_KEY
    if (!apiKey) return { error: 'MODEL_API_KEY is not set' }
    return {
      provider,
      url: env.MODEL_API_URL ?? 'https://api.anthropic.com/v1/messages',
      apiKey,
      model: env.MODEL ?? DEFAULT_ANTHROPIC_MODEL,
    }
  }
  if (provider === 'openai') {
    if (!env.MODEL_API_URL) return { error: 'MODEL_API_URL is not set' }
    if (!env.MODEL) return { error: 'MODEL is not set' }
    let base: URL
    try {
      base = new URL(env.MODEL_API_URL)
    } catch {
      return { error: 'MODEL_API_URL is not a valid URL' }
    }
    // Patient facts must not travel in clear text, even to a self-hosted model.
    if (base.protocol !== 'https:') return { error: 'MODEL_API_URL must use https' }
    return {
      provider,
      url: `${base.href.replace(/\/+$/, '')}/chat/completions`,
      // Self-hosted servers may run without a key inside a private network.
      apiKey: env.MODEL_API_KEY ?? '',
      model: env.MODEL,
    }
  }
  return { error: `Unknown MODEL_PROVIDER "${provider}"` }
}

/** Builds the upstream request for the configured provider. */
export function buildUpstreamRequest(
  config: ProviderConfig,
  systemPrompt: string,
  userContent: string,
): { url: string; init: RequestInit } {
  if (config.provider === 'anthropic') {
    return {
      url: config.url,
      init: {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': config.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: config.model,
          max_tokens: MAX_TOKENS,
          system: systemPrompt,
          messages: [{ role: 'user', content: userContent }],
        }),
      },
    }
  }
  return {
    url: config.url,
    init: {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: config.model,
        max_tokens: MAX_TOKENS,
        temperature: 0,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userContent },
        ],
      }),
    },
  }
}

/** Pulls the reply text out of a provider response. Returns '' if the shape is unexpected. */
export function extractReplyText(provider: ProviderName, response: unknown): string {
  if (typeof response !== 'object' || response === null) return ''
  if (provider === 'anthropic') {
    const content = (response as { content?: unknown }).content
    if (!Array.isArray(content)) return ''
    const block = content.find(
      (c): c is { type: 'text'; text: string } =>
        typeof c === 'object' && c !== null && c.type === 'text' && typeof c.text === 'string',
    )
    return block?.text ?? ''
  }
  const choices = (response as { choices?: unknown }).choices
  if (!Array.isArray(choices)) return ''
  const text: unknown = choices[0]?.message?.content
  return typeof text === 'string' ? text : ''
}

/**
 * Parses the JSON object inside a model reply. Models sometimes wrap it in prose or a code
 * fence, so this takes the outermost {...}. Returns undefined if there is no valid object.
 */
export function parseReplyJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return undefined
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown
  } catch {
    return undefined
  }
}
