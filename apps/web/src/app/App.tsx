import { lazy, Suspense } from 'react';
import { createBrowserRouter, RouterProvider } from 'react-router';
import { AppErrorBoundary, UnexpectedError } from './AppErrorBoundary';
import { LandingPage } from '../features/landing/LandingPage';

// The 3D bundle (three.js + R3F) is only downloaded when the visitor enters the experience.
const ExperiencePage = lazy(() => import('../features/experience/ExperiencePage'));

function FullScreenStatus({ text }: { text: string }) {
  return (
    <div role="status" className="grid h-full place-items-center text-on-surface-muted">
      {text}
    </div>
  );
}

const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  {
    path: '/experience',
    // E.g. the 3D part of the app could not be downloaded.
    errorElement: <UnexpectedError />,
    element: (
      <Suspense fallback={<FullScreenStatus text="Loading…" />}>
        <ExperiencePage />
      </Suspense>
    ),
  },
  { path: '*', element: <FullScreenStatus text="404" /> },
]);

export function App() {
  return (
    <AppErrorBoundary>
      <RouterProvider router={router} />
    </AppErrorBoundary>
  );
}
