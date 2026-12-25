import { z } from 'zod';
import { EMBEDDING_DIMENSIONS, ProviderError, type EmbeddingProvider } from '../ai.types';
import { callProvider } from './http';

const ResponseSchema = z.object({
  data: z.array(
    z.object({ index: z.number().int(), embedding: z.array(z.number()).length(EMBEDDING_DIMENSIONS) }),
  ),
  usage: z.object({ total_tokens: z.number().int() }),
});

/** Voyage AI embeddings, multilingual. Quality for Uzbek has to be measured before it is relied on. */
export class VoyageEmbedding implements EmbeddingProvider {
  readonly id: string;

  constructor(
    private readonly apiKey: string,
    private readonly model = 'voyage-4',
  ) {
    this.id = `voyage:${model}`;
  }

  async embed(texts: readonly string[], purpose: 'document' | 'query') {
    const response = await callProvider(
      'voyage',
      'https://api.voyageai.com/v1/embeddings',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: texts,
          model: this.model,
          input_type: purpose,
          output_dimension: EMBEDDING_DIMENSIONS,
        }),
      },
      { timeoutMs: purpose === 'query' ? 3000 : 30_000 },
    );
    const parsed = ResponseSchema.safeParse(await response.json().catch(() => null));
    if (!parsed.success || parsed.data.data.length !== texts.length) {
      throw new ProviderError('invalid-output', 'voyage: unexpected answer');
    }
    const vectors = parsed.data.data.toSorted((a, b) => a.index - b.index).map((d) => d.embedding);
    return { vectors, tokens: parsed.data.usage.total_tokens };
  }
}
