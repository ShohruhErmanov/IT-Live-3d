import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { roomTexts, useTourContent } from '../../state/tour-content';
import { ROOM_REGISTRY } from '@itla/scene-config';

/** Replaces the 3D view where the browser has no WebGL: the same rooms as text. */
export function RoomDirectory() {
  const locale = useExperienceStore((s) => s.locale);
  const data = useTourContent((s) => s.data);
  return (
    <main className="h-full overflow-y-auto">
      <div className="mx-auto max-w-2xl space-y-6 p-6 pt-24">
        <h1 className="text-2xl font-semibold">{t(locale, 'noWebGLTitle')}</h1>
        <p className="text-on-surface-muted">{t(locale, 'noWebGLText')}</p>
        <dl className="divide-y divide-white/10">
          {ROOM_REGISTRY.map((r) => ({ id: r.id, ...roomTexts(r.id, data) })).map((room) => (
            <div key={room.id} className="py-4">
              <dt className="font-semibold">{room.name[locale]}</dt>
              <dd className="text-on-surface-muted">{room.description[locale]}</dd>
            </div>
          ))}
        </dl>
      </div>
    </main>
  );
}
