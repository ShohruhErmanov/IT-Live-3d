import { useState } from 'react';
import type { AdminConversationSummary, AdminMessage } from '@itla/shared-types';
import { useLoad, usePages } from '../hooks';
import { Badge, formatDate, Page, SECONDARY, Table } from '../ui';

function Conversation({ id, onBack }: { id: string; onBack: () => void }) {
  const { data, error } = useLoad<AdminMessage[]>(`/conversations/${id}/messages`);
  return (
    <Page
      title="Suhbat"
      error={error}
      loading={!data}
      action={
        <button type="button" className={SECONDARY} onClick={onBack}>
          Ro'yxatga qaytish
        </button>
      }
    >
      <ol className="max-w-3xl space-y-3">
        {data?.map((message) => (
          <li
            key={message.id}
            className={`rounded-panel p-3 text-sm ${message.role === 'VISITOR' ? 'ml-12 bg-brand-700' : 'mr-12 bg-surface-2'}`}
          >
            <p className="whitespace-pre-line [overflow-wrap:anywhere]">{message.text}</p>
            <p className="mt-2 flex flex-wrap items-center gap-2 text-xs opacity-80">
              {formatDate(message.createdAt)}
              {message.grounding?.toLowerCase() === 'unknown' && <Badge tone="warn">Javob topilmadi</Badge>}
              {message.sources.length > 0 && <span>Manba: {message.sources.join(', ')}</span>}
              {message.provider && <span>{message.provider}</span>}
            </p>
          </li>
        ))}
      </ol>
    </Page>
  );
}

export function ConversationsPage() {
  const { data, error, more } = usePages<AdminConversationSummary>('/conversations');
  const [open, setOpen] = useState<string | null>(null);
  if (open) return <Conversation id={open} onBack={() => setOpen(null)} />;
  return (
    <Page title="Suhbatlar" error={error} loading={!data}>
      <p className="text-sm text-on-surface-muted">
        Telefon raqam va e-pochta suhbat matnidan saqlashdan oldin olib tashlanadi.
      </p>
      <Table head={['Boshlangan', 'Til', 'Xabarlar', 'Javobsiz', '']} empty="Hali suhbat yo'q.">
        {(data ?? []).map((c) => (
          <tr key={c.id}>
            <td>{formatDate(c.startedAt)}</td>
            <td>{c.locale}</td>
            <td>{c.messageCount}</td>
            <td>{c.unknownCount > 0 ? <Badge tone="warn">{c.unknownCount}</Badge> : 0}</td>
            <td>
              <button type="button" className={SECONDARY} onClick={() => setOpen(c.id)}>
                O'qish
              </button>
            </td>
          </tr>
        ))}
      </Table>
      {more && (
        <button type="button" className={SECONDARY} onClick={more}>
          Yana ko'rsatish
        </button>
      )}
    </Page>
  );
}
