import type { Locale, SpeechTiming } from '@itla/shared-types';

/**
 * Ports to outside AI services (ADR-008). Everything else in the API knows only these interfaces; the SDK or address of
 * a provider appears in `providers/<name>.ts` and nowhere else.
 */

export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
}

export interface LlmRequest {
  /** Stable part: rules and allowlists. The same for every visitor, so that providers can cache it. */
  system: string;
  history: readonly { role: 'visitor' | 'assistant'; text: string }[];
  /** This turn: context, retrieved sources and the visitor's message. */
  prompt: string;
  /** JSON schema the answer has to follow. */
  schema: Record<string, unknown>;
  signal?: AbortSignal;
}

export interface LlmProvider {
  /** Adapter and model, e.g. `anthropic:claude-opus-5-6`. Written to messages and usage records. */
  readonly id: string;
  /** Returns parsed but untrusted JSON; the caller validates it. */
  generate(request: LlmRequest): Promise<{ output: unknown; usage: TokenUsage }>;
}

export interface EmbeddingProvider {
  readonly id: string;
  /** Vectors with EMBEDDING_DIMENSIONS numbers, in the order of the texts. */
  embed(
    texts: readonly string[],
    purpose: 'document' | 'query',
  ): Promise<{ vectors: number[][]; tokens: number }>;
}
/** Fixed by the column `knowledge_chunks.embedding`. */
export const EMBEDDING_DIMENSIONS = 1024;

export interface SpeechToTextProvider {
  readonly id: string;
  /** 16 kHz mono PCM WAV. Returns an empty string if no speech was recognised. */
  transcribe(wav: Buffer, locale: Locale): Promise<string>;
}

/** Settings of the academy for the voice. Values at their standard are not sent. */
export interface VoiceStyle {
  /** Replaces the voice from the environment. */
  voiceId?: string;
  /** 1 = normal. */
  speed?: number;
  /** 0 = lively, 1 = even. */
  stability?: number;
  /** Replaces the model from the environment. */
  model?: string;
  /** Closeness to the original voice, 0 to 1. */
  similarity?: number;
  /** Exaggeration of the manner of the voice, 0 to 1. */
  style?: number;
}

export interface Speech {
  audio: Buffer;
  contentType: string;
  /** When each letter is heard; null if the provider does not tell. */
  timing: SpeechTiming | null;
}

export interface TextToSpeechProvider {
  readonly id: string;
  /** Names the voice that would speak; part of the key under which finished speech is kept. */
  voiceFor(locale: Locale): string;
  /** `id` for a style that names another model. */
  idFor?(style: VoiceStyle): string;
  /** Aborting `signal` ends the call; what was spoken by then may still be charged. */
  synthesize(text: string, locale: Locale, style?: VoiceStyle, signal?: AbortSignal): Promise<Speech>;
}

/** What the server was configured with; `null` = provider "none". */
export interface AiAdapters {
  llm: LlmProvider | null;
  embedding: EmbeddingProvider | null;
  speechToText: SpeechToTextProvider | null;
  textToSpeech: TextToSpeechProvider | null;
}
export const AI_ADAPTERS = Symbol('AI_ADAPTERS');

export type ProviderFailure =
  | 'timeout'
  | 'rate-limited'
  | 'refused'
  | 'invalid-output'
  | 'auth'
  | 'unavailable'
  /** No credits left. */
  | 'quota'
  /** The voice does not exist for this key. */
  | 'not-found'
  /** The provider does not accept the text, the model or a setting. */
  | 'invalid-request';

/** The only error adapters throw. The message is for the log and never contains a key or a visitor's text. */
export class ProviderError extends Error {
  constructor(
    readonly reason: ProviderFailure,
    message: string,
    /** The provider's own short codes, e.g. "voice_not_found". */
    readonly code = '',
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
