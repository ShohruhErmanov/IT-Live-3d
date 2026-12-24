import type { AdminQuestion, Locale } from '@itla/shared-types';
import { request } from '../api';
import { useAction, usePages } from '../hooks';
import { Badge, formatDate, Page, PRIMARY, SECONDARY, Table } from '../ui';
import type { Draft } from './KnowledgePage';

export function QuestionsPage({ onAnswer }: { onAnswer: (draft: Draft) => void }) {
  const { data, error, reload, more } = usePages<AdminQuestion>('/questions');
  const { busy, error: actionError, run } = useAction();
  return (
    <Page title="Javobsiz savollar" error={error ?? actionError} loading={!data}>
      <p className="text-sm text-on-surface-muted">
        Tasdiqlangan ma'lumot topilmagan savollar. Javobni bilimlar bazasiga yozing, tasdiqlangach virtual
        administrator undan foydalanadi.
      </p>
      <Table head={['Vaqt', 'Til', 'Savol', 'Holat', 'Amallar']} empty="Javobsiz savol yo'q.">
        {(data ?? []).map((q) => (
          <tr key={q.id}>
            <td>{formatDate(q.createdAt)}</td>
            <td>{q.locale}</td>
            <td className="max-w-md [overflow-wrap:anywhere]">{q.text}</td>
            <td>{q.resolved ? <Badge tone="good">Hal qilingan</Badge> : <Badge tone="warn">Ochiq</Badge>}</td>
            <td className="flex flex-wrap gap-2">
              {!q.resolved && (
                <button
                  type="button"
                  className={PRIMARY}
                  onClick={() =>
                    onAnswer({ topic: 'faq.', locale: q.locale as Locale, title: q.text.slice(0, 200) })
                  }
                >
                  Javob yozish
                </button>
              )}
              <button
                type="button"
                className={SECONDARY}
                disabled={busy}
                onClick={() =>
                  void run(() => request('PATCH', `/questions/${q.id}`, { resolved: !q.resolved })).then(
                    reload,
                  )
                }
              >
                {q.resolved ? 'Qayta ochish' : 'Hal qilindi'}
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
