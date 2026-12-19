import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** Top-level boundary. Scene-level boundaries (Phase 04) isolate WebGL failures from the rest of the UI. */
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
      return (
        <div role="alert" className="grid h-full place-items-center p-6 text-center">
          <p>Something went wrong. Please reload the page.</p>
        </div>
      );
    }
    return this.props.children;
  }
}
