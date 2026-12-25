# Phase 04: voice

> **Changed in Phase 06:** she talks by default, letter times move the mouth, and approved texts are kept as sound. Where this page differs,
> [PHASE_06_FINAL_REPORT](PHASE_06_FINAL_REPORT.md) is right.

Voice is optional. Text always works, and without a provider the microphone and sound buttons do not appear.

## 1. Flow

1. The visitor presses the microphone. Only now does the browser ask for permission.
2. The browser records until the second press, at most 30 seconds, and makes a WAV file (16 kHz, mono, 16 bit). Leaving the page or
   closing the panel stops the recording.
3. `POST /conversations/:id/transcriptions` returns the text. It appears in the input field; **the visitor checks and sends it**.
4. The answer comes as text. If sound is switched on, `POST /conversations/:id/messages/:turnId/speech` returns the audio.
   The route accepts the id of an answer, not a text, so nobody can use the paid voice for other purposes.
5. "Stop" ends playback. Sound is off until the visitor switches it on.

Recordings and spoken answers are never stored by the API.

## 2. Errors

| Case                              | Behaviour                                  |
| --------------------------------- | ------------------------------------------ |
| Permission refused, no microphone | Explanation, text stays available          |
| Nothing recognised                | Request to repeat or type                  |
| Provider fails or is too slow     | 502; message, text stays available         |
| Voice switched off by staff       | 503; buttons disappear with the next visit |

## 3. Provider

Evaluated by documentation only, in December 2026. No provider was called.

| Provider         | Uzbek recognition    | Uzbek voice            | Russian, English |
| ---------------- | -------------------- | ---------------------- | ---------------- |
| **Azure Speech** | `uz-UZ` documented   | `uz-UZ` Madina, Sardor | Yes              |
| ElevenLabs       | Listed by the vendor | Listed by the vendor   | Yes              |

Azure was chosen because it documents Uzbek in both directions with one key. Sources:
[languages](https://learn.microsoft.com/azure/ai-services/speech-service/language-support),
[speech to text](https://learn.microsoft.com/azure/ai-services/speech-service/rest-speech-to-text-short),
[text to speech](https://learn.microsoft.com/azure/ai-services/speech-service/rest-text-to-speech),
[ElevenLabs Uzbek](https://elevenlabs.io/speech-to-text/uzbek).

**Phase 05:** `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID` and `ELEVENLABS_MODEL_ID` switch ElevenLabs on; the tour speaks through its own cached
address ([PHASE_05_GUIDED_TOUR §4](PHASE_05_GUIDED_TOUR.md)). `pnpm voice:test` makes the sentences for the listening test.

**The quality of Uzbek speech is not verified.** Before voice is switched on for visitors, test it with at least 50 real sentences from
adults and children, including course names, and let native speakers judge the voice. Prices and latency must be checked at that time too.

Both have an adapter (`apps/api/src/ai/providers/{azure-speech,elevenlabs}.ts`). Neither has been called with a real key. The voice for
each language is set in `.env` (`AI_TTS_VOICE_UZ`, `_RU`, `_EN`). The page "Ulanishlar" of the admin app makes one real test call.

Another provider needs one class with `transcribe` or `synthesize` (`apps/api/src/ai/ai.types.ts`) and one line in the environment check.

## 4. Lip sync

Azure documents that its Uzbek voices do not deliver visemes. The mouth therefore follows the sound: loudness opens it, the balance of
frequencies chooses between four shapes ([character pipeline](BLENDER_CHARACTER_PIPELINE.md)). It is not phoneme-exact.

The state `speaking` and the movement of the mouth begin with the first sound, not with the request, and end with it. Pressing the
microphone or "stop" ends the voice at once. Checked in a browser on 25 December 2026 with a synthetic English voice.
