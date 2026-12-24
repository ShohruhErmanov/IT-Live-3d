import { Component, type ErrorInfo, type ReactNode } from 'react';
import { t, type MessageKey } from '../../i18n/messages';
import { useExperienceStore } from '../../state/experience-store';
import { PRIMARY } from './controls';

interface Props {
  message: MessageKey;
  action: MessageKey;
  onAction: () => void;
}

export function ErrorScreen({ message, action, onAction }: Props) {
  const locale = useExperienceStore((s) => s.locale);
  return (
    <div role="alert" className="absolute inset-0 grid place-items-center bg-surface-0/90 p-6 text-center">
      <div className="max-w-sm space-y-4">
        <p>{t(locale, message)}</p>
        <button type="button" className={PRIMARY} onClick={onAction}>
          {t(locale, action)}
        </button>
      </div>
    </div>
  );
}

export function DisplayErrorScreen() {
  return <ErrorScreen message="displayError" action="reload" onAction={() => window.location.reload()} />;
}

/** Keeps a failure of the 3D picture away from the rest of the page. */
export class SceneErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('3D view failed', error, info.componentStack);
  }

  override render() {
    return this.state.failed ? <DisplayErrorScreen /> : this.props.children;
  }
}
