import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t } from '../i18n/messages';
import { useExperienceStore } from '../state/experience-store';

export function UnexpectedError() {
  const locale = useExperienceStore((s) => s.locale);
  return (
    <div role="alert" className="grid h-full place-items-center p-6 text-center">
      <div className="space-y-4">
        <p>{t(locale, 'unexpectedError')}</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="min-h-11 rounded-control bg-brand-600 px-4 font-medium text-white hover:bg-brand-700"
        >
          {t(locale, 'reload')}
        </button>
      </div>
    </div>
  );
}

interface State {
  error: Error | null;
}

/** Top-level boundary; SceneErrorBoundary keeps failures of the 3D view away from the rest of the UI. */
export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    // Phase 07: forward to the error-reporting adapter (no PII).
    console.error('Unhandled UI error', error, info.componentStack);
  }

  override render() {
    if (this.state.error) {
      return <UnexpectedError />;
    }
    return this.props.children;
  }
}
