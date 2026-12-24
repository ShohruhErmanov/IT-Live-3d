import type { ApiEnv } from '../config/env';
import type { AiAdapters } from './ai.types';
import { AnthropicLlm } from './providers/anthropic';
import { AzureSpeechToText, AzureTextToSpeech } from './providers/azure-speech';
import { VoyageEmbedding } from './providers/voyage';

/** The one place where a provider name becomes an adapter. Required keys were checked by `loadEnv`. */
export function createAdapters(env: ApiEnv): AiAdapters {
  return {
    llm: env.AI_LLM_PROVIDER === 'anthropic' ? new AnthropicLlm(env.AI_LLM_MODEL, env.AI_LLM_API_KEY) : null,
    embedding:
      env.AI_EMBEDDING_PROVIDER === 'voyage'
        ? new VoyageEmbedding(env.AI_EMBEDDING_API_KEY!, env.AI_EMBEDDING_MODEL)
        : null,
    speechToText:
      env.AI_STT_PROVIDER === 'azure' ? new AzureSpeechToText(env.AI_STT_REGION!, env.AI_STT_API_KEY!) : null,
    textToSpeech:
      env.AI_TTS_PROVIDER === 'azure' ? new AzureTextToSpeech(env.AI_TTS_REGION!, env.AI_TTS_API_KEY!) : null,
  };
}
