# Phase 06: the administrator talks

25 December 2026. **She talks with the real ElevenLabs voice.** The owner entered the key in the evening; since then greeting, answers and one
room were spoken by ElevenLabs in a real browser. **Nobody has judged the pronunciation yet**: no program here can hear whether Uzbek sounds
natural.

Failures (no credits, outage, blocked sound) and most of the tour were tested with a **stand-in**: Windows speech on this computer in the
documented form of an ElevenLabs answer.

| Status                       | Meaning here                                             |
| ---------------------------- | -------------------------------------------------------- |
| COMPLETED AND VERIFIED       | Executed and checked                                     |
| IMPLEMENTED BUT NOT VERIFIED | Built, checked with the stand-in or automatic tests only |
| BLOCKED                      | Needs the key, the voice id or a person who listens      |

## 1. Existing voice audit: COMPLETED AND VERIFIED

[PHASE_06_VOICE_AUDIT](PHASE_06_VOICE_AUDIT.md), written before any change. Main reason for the silence: no key. Second reason: the
conversation was silent by default and would have stayed so with a key.

## 2. Bugs discovered

Ten, listed in the audit: silent by default; stopped sound that started all the same; new questions dropped while an answer was prepared; errors
never spoken; blocked sound shown as a broken service; requests that went on after an interruption; no second attempt; old preview in the
admin app; half of the mouth shapes unused; raw text sent to the voice.

## 3. Bugs fixed: COMPLETED AND VERIFIED

All ten. Two that were only found while testing: speaking stayed on between two sentences of the tour while the next sound was still loading, and
the model chosen by staff was not the one shown on the page "Ulanishlar".

## 4. ElevenLabs integration: COMPLETED AND VERIFIED

The real service answered with sound and letter times for `eleven_v4_turbo`, `eleven_v4` and `eleven_v3`. The first real run found a fault the
stand-in could not show: `eleven_v3` refuses the language code `uz`. It is now left out for that model.

- Official address `/v1/text-to-speech/{voice}/with-timestamps`; if a model refuses it, the plain address, and that is remembered.
- `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID`, `ELEVENLABS_OUTPUT_FORMAT`. A wrong format stops the start with a clear
  message; a missing key or voice is named in the log and on the page "Ulanishlar". Values are never printed.
- 20 s limit for everything together, two further attempts after 429, 5xx or a broken connection, at most 5000 characters.
- The same sentence wanted twice at the same moment is one request. When nobody waits any more, the request ends.
- 20 automatic tests against a local stand-in server: key, voice, credits, too many requests, outage, broken connection, empty answer, long text,
  uz/ru/en.

## 5. Voice and model selection: COMPLETED AND VERIFIED

The owner chose the ready-made voice "Sarah" (`EXAVITQu4vr4xnSDxMaL`) on 25 December 2026, after recordings of three voices and three models had
been prepared. Model: `eleven_v4_turbo`, the quickest of the three that list Uzbek. Both can be changed in the admin app.

## 6. Uzbek voice test: PARTIALLY COMPLETED

Real Uzbek recordings exist: greeting, o‘ and g‘, price with time and date. **They have not been judged by anybody.** Tested as text: numbers,
dates, times and phone numbers become Uzbek words, all apostrophes of o‘ and g‘ become one character, addresses, lists and emoji are not read
aloud, and staff can teach names (`IT LIVE = Ay Ti Layv`). These spellings are a guess until somebody has heard them.

## 7. Russian and English: NOT STARTED with the real voice

Sent with their own language and, if wanted, their own voice. Changing the language in the middle of the tour was checked in the browser with the
stand-in. Pronunciation was not heard.

## 8. Audio controller: COMPLETED AND VERIFIED

`voice/speech-player.ts` is the only place that makes sound. Play, pause and go on at the same word, stop, say again, mute, text only, loading,
blocked by the browser. In every browser run at most one sound was playing. An old answer never began after a newer question.

Interruption: a new question, the microphone, "stop" and closing the panel end the voice at once. The question stays in the context on the
server; an answer nobody has read does not.

## 9. Lip sync: COMPLETED AND VERIFIED, with limits

The mouth uses all eight shapes of the model, from the letter times of ElevenLabs; without times it follows the sound as before. Measured
with the real voice at 98 frames per second: the mouth follows the loudness by 20 ms (correlation 0.58), and is fully closed 15 frames after the
end. This does not prove that every letter has the right shape. ElevenLabs gives letters, not phonemes: good for Uzbek and Russian, rough for
English. It is **not** perfect lip sync.
[The eight shapes](screenshots/phase-06/mouth-shapes.jpg) are visible but gentle.

## 10. Character animation: COMPLETED AND VERIFIED

One state machine for panel, voice and figure with the twelve requested states. She says SPEAKING only while a sound is really
running. A recorded question: LISTENING > THINKING > GENERATING_AUDIO > SPEAKING > PAUSED > SPEAKING > IDLE. In long answers two ways of
moving take turns.

## 11. Tour: COMPLETED AND VERIFIED with the stand-in

All 15 stops explained themselves by voice with the same sentence as subtitle. Questions interrupt, are answered by voice, and she goes on with the
sentence at which she was interrupted. The texts are those that staff have approved.

## 12. Admin settings: COMPLETED AND VERIFIED

Voice on or off, languages, voice id, model, speed, stability, similarity, style, pronunciation list, behaviour in the tour, subtitles,
greeting in three languages, days for keeping finished speech, and a button that makes all speech anew. OWNER and ADMIN only; changes are written to
the audit log. The API key is not part of any page. Which settings a model ignores is not documented by ElevenLabs.

## 13. Performance: PARTIALLY COMPLETED

Real service from this computer, few measurements: an answer was heard 1.1 and 1.7 s after the question, the greeting after 2.7 s. The sound of
one long greeting took 1.9 to 2.6 s with `eleven_v4_turbo`, about 6 s with `eleven_v4`, 4.3 s with `eleven_v3`. The text always
appears first. Room texts, greeting and notices are kept as files (90 days, at most 600); **answers to visitors are never stored**. Speech is
sent as a whole, not as a stream: letter times and a safe stop were more important than the first half second.

## 14. Security: COMPLETED AND VERIFIED

Neither the address of ElevenLabs nor the name of the key is in the built site or admin app. Only answers that were really given, texts of the tour
and five fixed notices can be spoken, so nobody can use the paid voice for other texts. Separate limits for speech (20 a minute per visitor, 80
per address). Provider messages are not logged, only their short code. The microphone was never asked for in the run with voice output.

## 15. Test results

| Check                                                                       | Result       |
| --------------------------------------------------------------------------- | ------------ |
| Unit tests                                                                  | 558 of 558   |
| API tests with a real database                                              | 93 of 93     |
| Lint, types                                                                 | no errors    |
| Browser: conversation, trouble, blocked sound, no voice service             | passed       |
| Browser: tour controls, questions, single room, all rooms, broken voice     | passed       |
| Browser: phone size, three languages, no way, admin app                     | passed       |
| Browser with real ElevenLabs: greeting, answers, pause, interruption, mouth | passed       |
| Real phone, Safari, Firefox                                                 | **not done** |

Browser = headless Chrome on this computer. In two runs on a fully loaded computer three long geometry tests went over the limit of five seconds; the
limit is now thirty seconds, the checks themselves are unchanged.

## 16. Missing

1. Somebody who speaks Uzbek well, for the listening test.
2. A key for the language model. Without it the prepared, approved answers are used.
3. Enough credits. The remaining balance is not visible: the key may only make speech, on purpose.

## 17. Remaining tasks

1. Note words that she says wrongly and add them to the pronunciation list in the admin app. NOT STARTED
2. Hear Russian and English with the real voice. NOT STARTED
3. Try it on a real phone and in Safari. NOT STARTED

Acceptance: point 3 (ElevenLabs speaks the answer) is now verified. Point 1 (natural Uzbek) stays open until a person has listened.
