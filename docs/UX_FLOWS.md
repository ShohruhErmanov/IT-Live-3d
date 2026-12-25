# UX Flows

## 1. Entry & capability check

1. Landing loads without three.js. Language buttons (uz/ru/en), short intro, privacy note link, "Enter" CTA.
2. On "Enter": check WebGL2 availability and a quick GPU tier probe → choose `qualityTier`.
   - No WebGL2 → 2D tour with explanation ("Your device can't show the 3D tour; here is the same content in 2D").
3. Load reception (preloaded) with progress UI and "continue in 2D" option after 8 s.
4. Optional: brief exterior establishing shot (skippable, skipped automatically on mobile tier).

## 2. Greeting & visitor type

1. Salesperson plays `greeting`, speaks: introduction as the academy's **AI assistant** + offer of help.
2. Captions on by default; voice output starts muted until the visitor interacts (browser autoplay policy) — a clear
   "turn on sound" control.
3. Quick replies: "I'm a parent" / "I'm a student" / "Just looking around" / "Talk to a person".

## 3. Needs assessment → recommendation

See [COURSE_RECOMMENDATION_FLOW](COURSE_RECOMMENDATION_FLOW.md). Max ~4 questions, each skippable; visitor can type or
use quick replies; the assistant summarizes what it understood before recommending.

## 4. Guided tour

**Built in phase 05:** the receptionist walks ahead through 15 stops and explains each room by voice and subtitle; see
[PHASE_05_GUIDED_TOUR](PHASE_05_GUIDED_TOUR.md). The original design:

1. Assistant proposes a route based on the recommendation (e.g. academy-exterior → staircase → hall →
   study-room) computed with `findRoute`.
2. At each stop: camera moves to a curated viewpoint (`FOCUS_OBJECT`), short explanation (≤ 3 sentences), offer to play
   a lesson video or show projects.
3. Controls always visible: "Next", "Stay here", "Exit tour" (→ free exploration). Reduced motion → cuts instead of
   camera flights.

## 5. Free exploration

- Desktop: WASD/arrows move, mouse drag looks, click floor to walk there, click highlighted objects; `M` = map; `Esc` =
  release pointer / close dialogs. Pointer lock is never forced.
- Mobile: left joystick moves; swipe on the right half looks; tap floor to walk; tap objects (enlarged hit areas);
  assistant as a bottom sheet.
- Interactive objects show a highlight + label on hover/focus; activating opens the related sheet (video, projects,
  course, booking).

## 6. Accessibility path (keyboard / screen reader)

The room panel is the accessible mirror of the 3D world: room title (heading), lists of exits and viewpoints (buttons, implemented), list of interactive objects (buttons), assistant panel (live region for captions). All flows above can
be completed without using the canvas.

## 7. Lesson video

Opens in a modal player with captions (if the academy provides them), keyboard controls, and "back to the room". The
in-world screen shows a poster frame only (no autoplay of audio in the 3D world).

## 8. Trial lesson request

1. Triggered by `SHOW_BOOKING`, the reception desk / booking table object, or the "Trial lesson" button.
2. Fields: contact name, phone and/or e-mail, preferred language, child age (optional), preferred times (optional,
   free text), note (optional). Course preselected if known.
3. Consent checkbox (unticked) with link to privacy notice; submit disabled until checked.
4. Success screen: "Thank you — an administrator will contact you" (no promises of a specific time unless the academy
   defines one), option to continue the tour.
5. Errors: inline, specific, preserved input; network failure → retry with idempotency key (no duplicates).

## 9. Handoff to administrator

Assistant explains what happens next, offers the contact form (same consent rules), and shows academy contact info
from approved knowledge. Tour continues normally.

## 10. Voice interaction

Push-to-talk button (hold or tap-to-toggle), visible recording state, mic permission requested only on first use with
an explanation. On STT failure: "I didn't catch that — could you type it?" Text input is always available.

## 11. Error & degradation states

| Situation                        | Behaviour                                                           |
| -------------------------------- | ------------------------------------------------------------------- |
| Asset load failure               | Retry once, then 2D mode for that room                              |
| WebGL context lost               | Attempt restore; else 2D mode, assistant keeps working              |
| Assistant unavailable            | Panel shows contact options and booking form                        |
| Low FPS sustained (5 s < 24 fps) | Auto-downgrade quality with a dismissible notice                    |
| Offline                          | Banner; booking queued only if the visitor agrees, else "try again" |
