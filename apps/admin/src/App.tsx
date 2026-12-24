import { useEffect, useState } from 'react';
import { hasPermission, type Permission, type StaffProfile } from '@itla/shared-types';
import { ApiError, errorText, request, setSignedOutHandler } from './api';
import { ConversationsPage } from './pages/ConversationsPage';
import { CoursesPage } from './pages/CoursesPage';
import { KnowledgePage, type Draft } from './pages/KnowledgePage';
import { LeadsPage } from './pages/LeadsPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { QuestionsPage } from './pages/QuestionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ErrorNote, SECONDARY } from './ui';

/** The API checks every permission itself; here it only decides which entries make sense to show. */
const PAGES = {
  overview: { text: 'Umumiy holat', permission: 'viewOverview' },
  leads: { text: "So'rovlar", permission: 'manageLeads' },
  questions: { text: 'Javobsiz savollar', permission: 'editContent' },
  conversations: { text: 'Suhbatlar', permission: 'viewConversations' },
  courses: { text: 'Kurslar', permission: 'editContent' },
  knowledge: { text: 'Bilimlar bazasi', permission: 'editContent' },
  settings: { text: 'Sozlamalar', permission: 'manageSettings' },
} as const satisfies Record<string, { text: string; permission: Permission }>;
type PageId = keyof typeof PAGES;

function Dashboard({ staff, onLogout }: { staff: StaffProfile; onLogout: () => void }) {
  const [page, setPage] = useState<PageId>('overview');
  const [draft, setDraft] = useState<Draft | null>(null);
  const allowed = (Object.keys(PAGES) as PageId[]).filter((id) =>
    hasPermission(staff.role, PAGES[id].permission),
  );

  return (
    <div className="flex min-h-full flex-col lg:flex-row">
      <nav
        aria-label="Bo'limlar"
        className="flex shrink-0 gap-1 overflow-x-auto border-white/10 bg-surface-1 p-3 max-lg:border-b lg:sticky lg:top-0 lg:h-screen lg:w-56 lg:flex-col lg:border-r"
      >
        <p className="hidden px-3 py-2 font-semibold lg:block">IT LIVE, AI resepshn</p>
        {allowed.map((id) => (
          <button
            key={id}
            type="button"
            aria-current={page === id ? 'page' : undefined}
            onClick={() => {
              setDraft(null);
              setPage(id);
            }}
            className="min-h-10 rounded-control px-3 text-left text-sm whitespace-nowrap hover:bg-surface-2 aria-[current]:bg-surface-2"
          >
            {PAGES[id].text}
          </button>
        ))}
        <div className="flex items-center gap-2 lg:mt-auto lg:flex-col lg:items-stretch">
          <p className="px-3 text-sm whitespace-nowrap text-on-surface-muted">{staff.displayName}</p>
          <button type="button" className={SECONDARY} onClick={onLogout}>
            Chiqish
          </button>
        </div>
      </nav>
      <main className="min-w-0 flex-1 p-4 lg:p-6">
        {page === 'overview' && <OverviewPage />}
        {page === 'settings' && <SettingsPage />}
        {page === 'courses' && <CoursesPage staff={staff} />}
        {page === 'knowledge' && (
          <KnowledgePage staff={staff} start={draft} onStarted={() => setDraft(null)} />
        )}
        {page === 'leads' && <LeadsPage staff={staff} />}
        {page === 'conversations' && <ConversationsPage />}
        {page === 'questions' && (
          <QuestionsPage
            onAnswer={(answer) => {
              setDraft(answer);
              setPage('knowledge');
            }}
          />
        )}
      </main>
    </div>
  );
}

export function App() {
  const [staff, setStaff] = useState<StaffProfile | null>(null);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSignedOutHandler(() => setStaff(null));
    request<StaffProfile>('GET', '/auth/me')
      .then(({ data }) => setStaff(data))
      // Not signed in is the normal case here; everything else is worth telling.
      .catch((e: unknown) => {
        if (!(e instanceof ApiError && e.code === 'UNAUTHENTICATED')) setError(errorText(e));
      })
      .finally(() => setChecked(true));
  }, []);

  if (!checked) return null;
  if (!staff) {
    return (
      <>
        {error && (
          <div className="p-4">
            <ErrorNote>{error}</ErrorNote>
          </div>
        )}
        <LoginPage onLogin={setStaff} />
      </>
    );
  }
  return (
    <Dashboard
      staff={staff}
      onLogout={() => {
        request('POST', '/auth/logout').then(
          () => setStaff(null),
          (e: unknown) => window.alert(`Chiqib bo'lmadi: ${errorText(e)}`),
        );
      }}
    />
  );
}
