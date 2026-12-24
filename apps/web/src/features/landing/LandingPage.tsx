import { Link } from 'react-router';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { PRIMARY } from '../experience/controls';
import { LanguageSwitch } from '../experience/LanguageSwitch';
import portrait from './academy-portrait.webp';
import wide from './academy-wide.webp';

/** The picture is a render of the same model that the visitor walks through (scripts/optimize-web-assets.mjs). */
export function LandingPage() {
  const locale = useExperienceStore((s) => s.locale);

  return (
    <main className="relative flex h-full items-end overflow-hidden">
      <picture>
        <source media="(orientation: portrait)" srcSet={portrait} />
        <img src={wide} alt="" fetchPriority="high" className="absolute inset-0 size-full object-cover" />
      </picture>
      <div className="absolute inset-0 bg-linear-to-t from-surface-0 via-surface-0/70 via-40% to-transparent to-85% sm:bg-linear-to-tr" />
      <div className="absolute top-4 right-4 rounded-control bg-surface-1/90">
        <LanguageSwitch />
      </div>
      <div className="relative w-full max-w-2xl space-y-5 p-6 pb-10 sm:p-12">
        <h1 className="text-4xl font-semibold text-balance sm:text-6xl">IT LIVE ACADEMY 3D</h1>
        <p className="max-w-md sm:text-lg">{t(locale, 'tagline')}</p>
        <Link to="/experience" className={`${PRIMARY} px-6 text-base`}>
          {t(locale, 'enter')}
        </Link>
      </div>
    </main>
  );
}
