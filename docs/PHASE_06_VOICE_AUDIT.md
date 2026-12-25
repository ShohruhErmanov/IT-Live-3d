# Phase 06: audit of the voice before the work

State of commit `82eba35`, 25 December 2026. Read: chat panel, conversation service, both providers for speech, player, state
machine, narrator, character model, settings, database, tests. Nothing here was changed before this page was written.

## Why the administrator did not talk

| #   | Question                                   | Finding                                                                                                                                                                                  |
| --- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Are answers generated?                     | Yes. Without a language model (`AI_LLM_API_KEY` is empty) the prepared, approved answers are used.                                                                                       |
| 2   | Do they reach the page?                    | Yes, as one checked turn over server-sent events.                                                                                                                                        |
| 3   | Is audio generated?                        | **No. `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` in `.env` are empty**, so the server has no voice at all. This is the main reason, and only the owner of the account can remove it. |
| 4   | Would it have been played with a key?      | **Not in the conversation.** `soundOn` began as `false`; answers were spoken only after a click on the loudspeaker or the start of a tour.                                               |
| 5   | Did the page say why it is silent?         | Only in the tour. The conversation said nothing.                                                                                                                                         |
| 6   | Do audio requests get in each other's way? | Yes, see the bugs below.                                                                                                                                                                 |
| 7   | Is the state of the conversation kept?     | Yes, on the server, with history and needs of the visitor.                                                                                                                               |

## Bugs found in the code

1. The conversation is silent by default (row 4).
2. A sound that was stopped while it was still being decoded, or while the browser was waking up its sound output (up to
   1.5 s), **started all the same**. An old answer could be heard over a newer one.
3. While an answer was being prepared, a new question was dropped without a word; the visitor could not interrupt.
4. Errors ("not delivered", "nothing heard") were only written, never said.
5. "The browser blocks the sound" and "the voice service failed" were shown as the same problem, so nobody was told that
   one click would help.
6. The request for a sound went on after the visitor had interrupted; the result was thrown away but paid for.
7. A temporary failure of the voice service (429, 503) was final: no second attempt.
8. After a change of the voice in the admin app the preview of a room could play the old sound for a day, because its
   address did not change.
9. The mouth used 4 of the 8 mouth shapes the model has. Lips never closed on m, b, p and teeth never touched the lip on f, v.
10. Texts went to the voice as they are written: bullets, addresses and square brackets, which newer ElevenLabs models read
    as stage directions; three different characters for the apostrophe in o‘ and g‘.

## What exists already and is kept

- ElevenLabs and Azure adapters behind one interface, keys only on the server, `ELEVENLABS_*` short names.
- One `AudioContext` with an analyser in front of the volume; loudness and vowel colour move the mouth.
- State machine shared by panel, voice and figure; `speaking` begins with the sound, not with the text.
- Narrator of the tour: sentence by sentence, subtitle, gesture, pointing, pause, repeat, skip, questions in between.
- Files with finished speech of the tour; visitors who ask at the same time share one request.
- Staff settings for voice id, speed and stability; editable room texts; audit log; rate limits.
- Microphone only after a click; the recognised text is shown before it is sent.
- `pnpm voice:test`: difficult Uzbek sentences for a listening test.

## What ElevenLabs offers today (documentation read on 25 December 2026)

- [Text to speech with timing](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps):
  `POST /v1/text-to-speech/{voice_id}/with-timestamps` returns the audio and start and end of every **character**, also for
  the normalised text. These are not phonemes or visemes. The page does not say which models support it.
- [Models](https://elevenlabs.io/docs/overview/models): Uzbek is listed for `eleven_v4`, `eleven_v4_turbo` and `eleven_v3`, not
  for `eleven_multilingual_v2` or the flash models.
- [Voice settings](https://elevenlabs.io/docs/api-reference/text-to-speech/convert): stability, similarity, style, speed,
  speaker boost. Which model ignores which is not documented there.
- [Errors](https://elevenlabs.io/docs/eleven-api/resources/errors): 401 key, 402 credits, 404 voice, 400 text or settings, 429 too
  many or busy (try again with growing pauses), 500 and 503.

Uzbek is written almost as it is spoken, so the time of a letter is a good approximation of the time of a sound. This makes
lip movement from letter times possible for Uzbek and Russian; for English it is only a rough one.

## Plan

One speech service on the server for conversation, tour and notices (preparing the text, retries, one request for the same
sentence, cache with a limit); one controller for all sound in the browser; mouth from letter times with the sound as fallback;
two new states (sound is on its way, paused); the missing staff settings; tests with a server that behaves like ElevenLabs and
is always named as a stand-in.
