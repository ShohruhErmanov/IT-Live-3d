import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { useReceptionistStore } from '../receptionist/receptionist-store';
import { ControlsHelp } from './ControlsHelp';
import { PRIMARY, SECONDARY } from './controls';

interface Props {
  ready: boolean;
  /** 0 … 1 */
  progress: number;
}

/** First screen over the live picture of the street: what this is, how to move, and the choice between the two modes. */
export function WelcomeScreen({ ready, progress }: Props) {
  const locale = useExperienceStore((s) => s.locale);
  const start = useExperienceStore((s) => s.start);
  const { startSound } = useReceptionistStore.getState();
  const percent = Math.round(progress * 100);

  return (
    <section
      aria-labelledby="welcome-title"
      className="absolute inset-0 flex items-end overflow-y-auto bg-linear-to-t from-surface-0 via-surface-0/75 to-surface-0/10 sm:bg-linear-to-r"
    >
      <div className="mt-auto w-full max-w-xl space-y-5 p-6 pt-24 sm:p-12">
        <h1 id="welcome-title" className="text-3xl font-semibold text-balance sm:text-5xl">
          {t(locale, 'welcomeTitle')}
        </h1>
        <p className="max-w-md text-on-surface-muted sm:text-lg">{t(locale, 'welcomeText')}</p>
        {ready ? (
          <div className="flex flex-wrap gap-3">
            <button type="button" className={`${PRIMARY} px-6 text-base`} onClick={() => start('free')}>
              {t(locale, 'startFree')}
            </button>
            <button
              type="button"
              className={`${SECONDARY} px-6 text-base`}
              onClick={() => {
                startSound();
                start('guided');
              }}
            >
              {t(locale, 'startTour')}
            </button>
          </div>
        ) : (
          <div className="max-w-xs space-y-2">
            <p role="status" className="text-sm text-on-surface-muted">
              {t(locale, 'loading')}
            </p>
            <div
              role="progressbar"
              aria-label={t(locale, 'loading')}
              aria-valuenow={percent}
              className="h-1.5 overflow-hidden rounded-full bg-surface-2"
            >
              <div
                className="h-full origin-left rounded-full bg-accent-500 transition-transform duration-(--duration-normal)"
                style={{ transform: `scaleX(${progress})` }}
              />
            </div>
          </div>
        )}
        <div>
          <h2 className="mb-2 text-sm font-semibold">{t(locale, 'controls')}</h2>
          <ControlsHelp />
        </div>
      </div>
    </section>
  );
}
