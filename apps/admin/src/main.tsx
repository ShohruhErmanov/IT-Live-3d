import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

/**
 * Admin entry point. Intentionally renders a status page only: authentication, RBAC and CMS screens are Phase 06.
 * Shipping fake dashboards here would misrepresent the project's state.
 */
function AdminShell() {
  return (
    <main className="grid h-full place-items-center p-6 text-center">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold">IT LIVE ACADEMY 3D — Admin</h1>
        <p className="text-on-surface-muted">
          Not implemented yet. Planned in Phase 06 (see docs/ADMIN_ARCHITECTURE.md).
        </p>
      </div>
    </main>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Root element #root not found');
createRoot(rootElement).render(
  <StrictMode>
    <AdminShell />
  </StrictMode>,
);
