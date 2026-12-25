import type { AssistantAction, AssistantTurn, Locale } from '@itla/shared-types';
import { t } from '../../i18n/messages';
import { findObject, useExperienceStore } from '../../state/experience-store';
import { roomTexts, useRoomTexts } from '../../state/tour-content';
import { PRIMARY, SECONDARY } from '../experience/controls';
import { CourseCard } from './CourseCard';
import { useReceptionistStore } from './receptionist-store';

/** Text of the button for an action the visitor has to agree to; null for everything that needs no button. */
function buttonText(action: AssistantAction, locale: Locale): string | null {
  switch (action.type) {
    case 'NAVIGATE_TO_ROOM':
      return `${t(locale, 'goTo')}: ${roomTexts(action.roomId).name[locale]}`;
    case 'START_TOUR':
      return t(locale, 'startTour');
    case 'RETURN_TO_RECEPTION':
      return t(locale, 'backToReception');
    case 'FOCUS_OBJECT':
      return findObject(action.sceneId, action.objectId) ? t(locale, 'showObject') : null;
    case 'SHOW_BOOKING':
      return t(locale, 'openTrialForm');
    case 'REQUEST_ADMIN_HANDOFF':
      return t(locale, 'openCallbackForm');
    default:
      return null;
  }
}

function RoomInfo({
  action,
  turn,
}: {
  action: Extract<AssistantAction, { type: 'SHOW_ROOM_INFO' }>;
  turn: AssistantTurn;
}) {
  const locale = useExperienceStore((s) => s.locale);
  const started = useExperienceStore((s) => s.started);
  const perform = useReceptionistStore((s) => s.perform);
  const room = useRoomTexts(action.roomId);
  const offered = turn.actions.some((a) => a.type === 'NAVIGATE_TO_ROOM' && a.roomId === action.roomId);
  return (
    <article className="rounded-control border border-white/10 bg-surface-0/60 p-3 text-sm">
      <h3 className="font-semibold">{room.name[locale]}</h3>
      <p className="mt-1 text-on-surface-muted">{room.description[locale]}</p>
      {started && !offered && (
        <button
          type="button"
          className={`${SECONDARY} mt-2`}
          onClick={() => perform({ type: 'NAVIGATE_TO_ROOM', roomId: action.roomId })}
        >
          {t(locale, 'goThere')}
        </button>
      )}
    </article>
  );
}

/** Everything an answer offers besides its text. Moving the visitor always needs a click on one of these buttons. */
export function TurnActions({ turn }: { turn: AssistantTurn }) {
  const locale = useExperienceStore((s) => s.locale);
  const started = useExperienceStore((s) => s.started);
  const perform = useReceptionistStore((s) => s.perform);
  const openForm = useReceptionistStore((s) => s.openForm);

  return turn.actions.map((action, i) => {
    if (action.type === 'SHOW_COURSE')
      return <CourseCard key={i} courseId={action.courseId} locale={locale} />;
    if (action.type === 'COMPARE_COURSES') {
      return action.courseIds.map((id) => <CourseCard key={id} courseId={id} locale={locale} />);
    }
    if (action.type === 'SHOW_ROOM_INFO') return <RoomInfo key={i} action={action} turn={turn} />;
    const text = buttonText(action, locale);
    if (!text) return null;
    if (action.type === 'SHOW_BOOKING' || action.type === 'REQUEST_ADMIN_HANDOFF') {
      return (
        <button key={i} type="button" className={SECONDARY} onClick={() => openForm(action)}>
          {text}
        </button>
      );
    }
    // Without a walk through the 3D building there is nowhere to go.
    if (!started) return null;
    return (
      <button key={i} type="button" className={PRIMARY} onClick={() => perform(action)}>
        {text}
      </button>
    );
  });
}
