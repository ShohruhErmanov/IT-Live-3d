import { SUPPORTED_LOCALES } from '@itla/shared-config';
import { t } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';

export function LanguageSwitch() {
  const locale = useExperienceStore((s) => s.locale);
  const setLocale = useExperienceStore((s) => s.setLocale);
  return (
    <nav aria-label={t(locale, 'language')} className="flex gap-1">
      {SUPPORTED_LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          lang={code}
          aria-pressed={locale === code}
          onClick={() => setLocale(code)}
          className="min-h-11 min-w-11 rounded-control text-sm font-medium text-on-surface-muted uppercase hover:text-on-surface aria-pressed:bg-surface-2 aria-pressed:text-on-surface"
        >
          {code}
        </button>
      ))}
    </nav>
  );
}
