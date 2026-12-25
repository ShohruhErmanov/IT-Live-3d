import { Logger } from '@nestjs/common';
import type { ProviderStatus } from '@itla/shared-types';
import type { ApiEnv } from '../config/env';
import type { AiAdapters } from './ai.types';
import { AnthropicLlm } from './providers/anthropic';
import { AZURE_VOICES, AzureSpeechToText, AzureTextToSpeech } from './providers/azure-speech';
import { ElevenLabsSpeechToText, ElevenLabsTextToSpeech, speaksUzbek } from './providers/elevenlabs';
import { OpenAiLlm } from './providers/openai';
import { VoyageEmbedding } from './providers/voyage';

type Kind = ProviderStatus['kind'];
type Variable = keyof ApiEnv;

const CHOICE = {
  llm: 'AI_LLM_PROVIDER',
  embedding: 'AI_EMBEDDING_PROVIDER',
  'speech-to-text': 'AI_STT_PROVIDER',
  'text-to-speech': 'AI_TTS_PROVIDER',
} as const satisfies Record<Kind, Variable>;

const VOICES: readonly string[] & readonly Variable[] = [
  'AI_TTS_VOICE_UZ',
  'AI_TTS_VOICE_RU',
  'AI_TTS_VOICE_EN',
];

/** Variables without which a chosen provider cannot work. */
const NEEDS: Partial<Record<`${Kind}:${string}`, readonly Variable[]>> = {
  // Without a key the Anthropic SDK looks for its own credentials (`ant auth login`), so nothing is certain to be missing.
  'llm:openai': ['AI_LLM_MODEL', 'AI_LLM_API_KEY'],
  'embedding:voyage': ['AI_EMBEDDING_API_KEY'],
  'speech-to-text:azure': ['AI_STT_API_KEY', 'AI_STT_REGION'],
  'speech-to-text:elevenlabs': ['AI_STT_API_KEY'],
  'text-to-speech:azure': ['AI_TTS_API_KEY', 'AI_TTS_REGION'],
  'text-to-speech:elevenlabs': ['AI_TTS_API_KEY', ...VOICES],
};

/** Which provider the environment names for a task, and which variables it still lacks. Names only, never values. */
export function providerChoice(env: ApiEnv, kind: Kind): { selected: string | null; missing: string[] } {
  const selected = env[CHOICE[kind]];
  if (selected === 'none') return { selected: null, missing: [] };
  let missing: string[] = (NEEDS[`${kind}:${selected}`] ?? []).filter((name) => !env[name]);
  // One voice is enough to begin with, and this is the line of `.env` that people fill in.
  if (VOICES.every((name) => missing.includes(name)))
    missing = [...missing.filter((name) => !VOICES.includes(name)), 'ELEVENLABS_VOICE_ID'];
  // A server of one's own that speaks the OpenAI interface may work without a key.
  return {
    selected,
    missing: env.AI_LLM_BASE_URL ? missing.filter((name) => name !== 'AI_LLM_API_KEY') : missing,
  };
}

/**
 * The one place where a provider name becomes an adapter. An incomplete provider becomes none at all: the receptionist
 * says openly that it works without AI, and the admin app names the missing variables.
 */
export function createAdapters(env: ApiEnv): AiAdapters {
  const ready = (kind: Kind) => {
    const { selected, missing } = providerChoice(env, kind);
    return missing.length === 0 ? selected : null;
  };
  const llm = ready('llm');
  const speechToText = ready('speech-to-text');
  const textToSpeech = ready('text-to-speech');
  if (textToSpeech === 'elevenlabs' && env.AI_TTS_MODEL && !speaksUzbek(env.AI_TTS_MODEL)) {
    new Logger('AiAdapters').warn(`The speech model ${env.AI_TTS_MODEL} is not listed for Uzbek`);
  }
  const voices = { uz: env.AI_TTS_VOICE_UZ, ru: env.AI_TTS_VOICE_RU, en: env.AI_TTS_VOICE_EN };

  return {
    llm:
      llm === 'anthropic'
        ? new AnthropicLlm(env.AI_LLM_MODEL, env.AI_LLM_API_KEY)
        : llm === 'openai'
          ? new OpenAiLlm(env.AI_LLM_MODEL!, env.AI_LLM_API_KEY, env.AI_LLM_BASE_URL)
          : null,
    embedding: ready('embedding')
      ? new VoyageEmbedding(env.AI_EMBEDDING_API_KEY!, env.AI_EMBEDDING_MODEL)
      : null,
    speechToText:
      speechToText === 'azure'
        ? new AzureSpeechToText(env.AI_STT_REGION!, env.AI_STT_API_KEY!)
        : speechToText === 'elevenlabs'
          ? new ElevenLabsSpeechToText(env.AI_STT_API_KEY!, env.AI_STT_MODEL)
          : null,
    textToSpeech:
      textToSpeech === 'azure'
        ? new AzureTextToSpeech(env.AI_TTS_REGION!, env.AI_TTS_API_KEY!, {
            uz: voices.uz ?? AZURE_VOICES.uz,
            ru: voices.ru ?? AZURE_VOICES.ru,
            en: voices.en ?? AZURE_VOICES.en,
          })
        : textToSpeech === 'elevenlabs'
          ? new ElevenLabsTextToSpeech(
              env.AI_TTS_API_KEY!,
              { uz: voices.uz!, ru: voices.ru!, en: voices.en! },
              { model: env.AI_TTS_MODEL, outputFormat: env.ELEVENLABS_OUTPUT_FORMAT },
            )
          : null,
  };
}
