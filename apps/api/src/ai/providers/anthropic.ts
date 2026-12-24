import Anthropic from '@anthropic-ai/sdk';
import { ProviderError, type LlmProvider, type LlmRequest, type TokenUsage } from '../ai.types';

export const DEFAULT_ANTHROPIC_MODEL = 'claude-opus-5-6';
const TIMEOUT_MS = 25_000;
/** Room for thinking plus a short answer; the answer itself is limited by the prompt and by the server. */
const MAX_TOKENS = 8000;

/**
 * Claude through the official SDK. Without an explicit key the SDK looks for its own credentials (environment variable
 * or `ant auth login`).
 */
export class AnthropicLlm implements LlmProvider {
  readonly id: string;
  private readonly client: Anthropic;

  constructor(
    private readonly model: string = DEFAULT_ANTHROPIC_MODEL,
    apiKey?: string,
    client?: Anthropic,
  ) {
    this.id = `anthropic:${model}`;
    this.client = client ?? new Anthropic({ ...(apiKey && { apiKey }), timeout: TIMEOUT_MS, maxRetries: 1 });
  }

  async generate(request: LlmRequest): Promise<{ output: unknown; usage: TokenUsage }> {
    let response: Anthropic.Beta.BetaMessage;
    try {
      response = await this.client.beta.messages.create(
        {
          model: this.model,
          max_tokens: MAX_TOKENS,
          // A safety classifier may decline a harmless question, for example about a cybersecurity course. The provider
          // then runs the same request on the model it recommends instead of returning nothing.
          betas: ['server-side-fallback-2026-07-01'],
          fallbacks: 'default',
          system: [{ type: 'text', text: request.system, cache_control: { type: 'ephemeral' } }],
          // A conversation needs quick answers more than deep reasoning.
          output_config: { effort: 'low', format: { type: 'json_schema', schema: request.schema } },
          messages: [
            ...request.history.map(({ role, text }) => ({
              role: role === 'visitor' ? ('user' as const) : ('assistant' as const),
              content: text,
            })),
            { role: 'user' as const, content: request.prompt },
          ],
        },
        { signal: request.signal },
      );
    } catch (error) {
      throw toProviderError(error);
    }
    if (response.stop_reason === 'refusal') throw new ProviderError('refused', 'anthropic: declined');
    if (response.stop_reason !== 'end_turn') {
      throw new ProviderError('invalid-output', `anthropic: stopped with ${response.stop_reason}`);
    }
    const text = response.content.findLast((block) => block.type === 'text')?.text ?? '';
    const { usage } = response;
    try {
      return {
        output: JSON.parse(text) as unknown,
        usage: {
          inputTokens: usage.input_tokens + (usage.cache_creation_input_tokens ?? 0),
          outputTokens: usage.output_tokens,
          cachedTokens: usage.cache_read_input_tokens ?? 0,
        },
      };
    } catch {
      throw new ProviderError('invalid-output', 'anthropic: answer is not JSON');
    }
  }
}

function toProviderError(error: unknown): unknown {
  if (error instanceof Anthropic.APIConnectionTimeoutError) {
    return new ProviderError('timeout', 'anthropic: no answer in time');
  }
  if (error instanceof Anthropic.APIUserAbortError) return error;
  if (error instanceof Anthropic.APIConnectionError)
    return new ProviderError('unavailable', 'anthropic: not reachable');
  if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
    return new ProviderError('auth', `anthropic: HTTP ${error.status}`);
  }
  if (error instanceof Anthropic.RateLimitError)
    return new ProviderError('rate-limited', 'anthropic: HTTP 429');
  if (error instanceof Anthropic.APIError)
    return new ProviderError('unavailable', `anthropic: HTTP ${error.status}`);
  // The SDK reports missing credentials with a plain error before it sends anything.
  if (error instanceof Anthropic.AnthropicError)
    return new ProviderError('auth', 'anthropic: no usable credentials');
  return error;
}
