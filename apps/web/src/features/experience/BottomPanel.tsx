import { ROOM_REGISTRY, getRoom, getScene } from '@itla/scene-config';
import type { InteractiveObject } from '@itla/scene-config';
import { t } from '../../i18n/messages';
import { findObject, useExperienceStore } from '../../state/experience-store';
import { useReceptionistStore } from '../receptionist/receptionist-store';
import { useIsLed } from '../tour/narrator';
import { TourPanel } from '../tour/TourPanel';
import { roomTexts } from '../../state/tour-content';
import { PANEL, PRIMARY, SECONDARY } from './controls';
import { Key } from './Key';
import { objectLabel } from './object-label';

const CARD = `${PANEL} pointer-events-auto w-full max-w-lg p-5`;

function ObjectCard({ object }: { object: InteractiveObject }) {
  const locale = useExperienceStore((s) => s.locale);
  const closeObject = useExperienceStore((s) => s.closeObject);
  const { interaction } = object;
  if (interaction?.type !== 'room' && interaction?.type !== 'inspect') return null;
  const room = interaction.type === 'room' ? getRoom(interaction.roomId) : null;
  const texts = room && roomTexts(room.id);
  const title = texts ? texts.name : interaction.type === 'inspect' ? interaction.title : null;
  const text = texts ? texts.description : interaction.type === 'inspect' ? interaction.text : null;

  return (
    <section role="status" className={CARD}>
      <h2 className="text-lg font-semibold">{title?.[locale]}</h2>
      <p className="mt-1 text-on-surface-muted">{text?.[locale]}</p>
      {room?.interior === 'unseen' && (
        <p className="mt-2 text-sm text-on-surface-muted">{t(locale, 'unseenRoom')}</p>
      )}
      <button type="button" className={`${SECONDARY} mt-4`} onClick={closeObject}>
        {t(locale, 'close')} <Key>E</Key>
      </button>
    </section>
  );
}

function TravelBar() {
  const locale = useExperienceStore((s) => s.locale);
  const travel = useExperienceStore((s) => s.travel);
  const skipWalk = useExperienceStore((s) => s.skipWalk);
  const { sceneId, position } = travel.to;
  // Several rooms share the hall: name the one whose arrival point this is.
  const room = ROOM_REGISTRY.find((candidate) => {
    const entry = getScene(candidate.sceneId).entryPoints.find((e) => e.id === candidate.entryPointId);
    return candidate.sceneId === sceneId && entry?.position === position;
  });
  const name = room ? roomTexts(room.id).name : getScene(sceneId).title;
  return (
    <div className={`${PANEL} pointer-events-auto flex items-center gap-3 py-1 pr-1 pl-4 text-sm`}>
      <span role="status">
        {t(locale, 'onTheWay')}: {name[locale]}
      </span>
      <button type="button" className={SECONDARY} onClick={skipWalk}>
        {t(locale, 'skip')}
      </button>
    </div>
  );
}

/** Nobody is moved through walls or taken somewhere without being asked. */
function NoWayCard() {
  const locale = useExperienceStore((s) => s.locale);
  const { goDirectly, dismissNoWay } = useExperienceStore.getState();
  return (
    <section role="alert" className={CARD}>
      <p>{t(locale, 'noWay')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={PRIMARY} onClick={goDirectly}>
          {t(locale, 'goDirectly')}
        </button>
        <button type="button" className={SECONDARY} onClick={dismissNoWay}>
          {t(locale, 'close')}
        </button>
      </div>
    </section>
  );
}

/** One thing at a time at the bottom of the picture: journey, open object, tour stop, or the object in front. */
export function BottomPanel() {
  const locale = useExperienceStore((s) => s.locale);
  const sceneId = useExperienceStore((s) => s.sceneId);
  const travelling = useExperienceStore((s) => s.travelling);
  const travelStyle = useExperienceStore((s) => s.travel.style);
  const openObjectId = useExperienceStore((s) => s.openObjectId);
  const nearbyObjectId = useExperienceStore((s) => s.nearbyObjectId);
  const tour = useExperienceStore((s) => s.tour);
  const activateObject = useExperienceStore((s) => s.activateObject);
  const noWay = useExperienceStore((s) => s.noWay);

  // The conversation stands at the right; everything else keeps to the free part of the picture.
  const chatOpen = useReceptionistStore((s) => s.open);
  const isLed = useIsLed();

  const open = findObject(sceneId, openObjectId);
  const inFront = findObject(sceneId, nearbyObjectId);
  // Nobody has to be invited to a conversation that is already going on.
  const nearby = chatOpen && inFront?.interaction?.type === 'receptionist' ? null : inFront;

  let content;
  if (noWay) content = <NoWayCard />;
  else if (tour && tour.status !== 'paused' && !open) content = <TourPanel tour={tour} />;
  else if (travelling) content = travelStyle === 'walk' && <TravelBar />;
  else if (open) content = <ObjectCard object={open} />;
  else {
    content = (
      <>
        {nearby && (
          <button
            type="button"
            className={`${PRIMARY} pointer-events-auto shadow-lg`}
            onClick={() => activateObject(nearby.id)}
          >
            <Key>E</Key> {objectLabel(sceneId, nearby, locale)}
          </button>
        )}
        {tour && <TourPanel tour={tour} />}
      </>
    );
  }

  return (
    <div
      className={`pointer-events-none absolute inset-x-4 bottom-6 flex flex-col items-center gap-3 ${chatOpen ? 'sm:right-[27rem]' : 'max-lg:bottom-20'} ${isLed ? '' : 'pointer-coarse:bottom-44'}`}
    >
      {content}
    </div>
  );
}
