import { z } from 'zod';
import { ProviderError, type LlmProvider, type LlmRequest, type TokenUsage } from '../ai.types';
import { callProvider } from './http';

export const OPENAI_BASE_URL = 'https://api.openai.com/v1';
const TIMEOUT_MS = 25_000;
/** Includes hidden reasoning tokens; the answer itself is limited by the prompt and by the server. */
const MAX_TOKENS = 8000;

const ResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullable(),
        message: z.object({ content: z.string().nullish(), refusal: z.string().nullish() }),
      }),
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().int(),
      completion_tokens: z.number().int(),
      prompt_tokens_details: z.object({ cached_tokens: z.number().int().nullish() }).nullish(),
    })
    .nullish(),
});

/**
 * OpenAI Chat Completions with a strict JSON schema, and every server that offers the same interface (`AI_LLM_BASE_URL`).
 * The model has no default: which one is current and affordable is a decision of whoever runs the academy.
 */
export class OpenAiLlm implements LlmProvider {
  readonly id: string;

  constructor(
    private readonly model: string,
    private readonly apiKey?: string,
    private readonly baseUrl = OPENAI_BASE_URL,
  ) {
    this.id = `openai:${model}`;
  }

  async generate(request: LlmRequest): Promise<{ output: unknown; usage: TokenUsage }> {
    const response = await callProvider(
      'openai',
      `${this.baseUrl.replace(/\/$/, '')}/chat/completions`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(this.apiKey && { Authorization: `Bearer ${this.apiKey}` }),
        },
        body: JSON.stringify({
          model: this.model,
          max_completion_tokens: MAX_TOKENS,
          // The provider must not keep conversations of visitors for its own dashboards.
          store: false,
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'receptionist_answer', strict: true, schema: request.schema },
          },
          messages: [
            { role: 'system', content: request.system },
            ...request.history.map(({ role, text }) => ({
              role: role === 'visitor' ? 'user' : 'assistant',
              content: text,
            })),
            { role: 'user', content: request.prompt },
          ],
        }),
        ...(request.signal && { signal: request.signal }),
      },
      { timeoutMs: TIMEOUT_MS },
    );
    const parsed = ResponseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ProviderError('invalid-output', 'openai: unexpected answer');
    const { choices, usage } = parsed.data;
    const { finish_reason: reason, message } = choices[0]!;
    if (message.refusal || reason === 'content_filter')
      throw new ProviderError('refused', 'openai: declined');
    if (reason !== 'stop') throw new ProviderError('invalid-output', `openai: stopped with ${reason}`);
    const cachedTokens = usage?.prompt_tokens_details?.cached_tokens ?? 0;
    try {
      return {
        output: JSON.parse(message.content ?? '') as unknown,
        usage: {
          inputTokens: (usage?.prompt_tokens ?? 0) - cachedTokens,
          outputTokens: usage?.completion_tokens ?? 0,
          cachedTokens,
        },
      };
    } catch {
      throw new ProviderError('invalid-output', 'openai: answer is not JSON');
    }
  }
}
