import { Link } from 'react-router';
import { SUPPORTED_LOCALES } from '@itla/shared-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';

export function LandingPage() {
  const locale = useExperienceStore((s) => s.locale);
  const setLocale = useExperienceStore((s) => s.setLocale);

  return (
    <main className="mx-auto flex h-full max-w-3xl flex-col items-center justify-center gap-8 p-6 text-center">
      <nav aria-label="Language" className="flex gap-2">
        {SUPPORTED_LOCALES.map((code) => (
          <button
            key={code}
            type="button"
            onClick={() => setLocale(code)}
            aria-pressed={locale === code}
            className="min-h-11 min-w-11 rounded-control border border-surface-2 px-3 uppercase aria-pressed:bg-brand-600"
          >
            {code}
          </button>
        ))}
      </nav>
      <h1 className="text-4xl font-bold tracking-tight">IT LIVE ACADEMY 3D</h1>
      <p className="text-on-surface-muted">{t(locale, 'tagline')}</p>
      <Link
        to="/experience"
        className="min-h-11 rounded-control bg-brand-600 px-6 py-3 font-semibold text-white hover:bg-brand-700"
      >
        {t(locale, 'enter')}
      </Link>
    </main>
  );
}
