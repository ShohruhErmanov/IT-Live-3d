import type { AdminOverview, UsageDay } from '@itla/shared-types';
import { useLoad } from '../hooks';
import { kindName } from '../labels';
import { ProvidersTable } from '../ProvidersTable';
import { Badge, CARD, Page, Table } from '../ui';

function Figure({ label, value, note }: { label: string; value: number; note?: string }) {
  return (
    <div className={CARD}>
      <p className="text-sm text-on-surface-muted">{label}</p>
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      {note && <p className="text-xs text-on-surface-muted">{note}</p>}
    </div>
  );
}

export function OverviewPage() {
  const { data, error } = useLoad<AdminOverview>('/overview');
  const usage = useLoad<UsageDay[]>('/usage?days=14');
  return (
    <Page title="Umumiy holat" error={error} loading={!data}>
      {data && (
        <>
          <p>
            Ishlash tartibi:{' '}
            {data.mode === 'ai' ? (
              <Badge tone="good">Sun'iy intellekt javob beradi</Badge>
            ) : (
              <Badge tone="warn">Tayyor javoblar: til modeli ulanmagan yoki o'chirilgan</Badge>
            )}
          </p>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Figure label="Yangi so'rovlar" value={data.newLeads} />
            <Figure label="Javobsiz savollar" value={data.openQuestions} />
            <Figure label="Bugungi suhbatlar" value={data.conversationsToday} />
            <Figure label="Bugun model javoblari" value={data.aiTurnsToday} />
            <Figure label="Bugungi xatolar" value={data.errorsToday} />
            <Figure
              label="E'lon qilingan kurslar"
              value={data.courses.published}
              note={`jami ${data.courses.total}`}
            />
            <Figure
              label="Tasdiqlangan hujjatlar"
              value={data.knowledge.approved}
              note={`jami ${data.knowledge.total}, indekslanmagan ${data.knowledge.notIndexed}`}
            />
          </div>
          <h2 className="text-lg font-semibold">Provayderlar</h2>
          <ProvidersTable providers={data.providers} />
        </>
      )}
      <h2 className="text-lg font-semibold">Provayderlardan foydalanish, 14 kun</h2>
      {usage.data && (
        <Table
          head={[
            'Kun',
            'Vazifa',
            'Provayder',
            'Chaqiruv',
            'Xato',
            'Kirish tokeni',
            'Chiqish tokeni',
            "O'rtacha, ms",
          ]}
          empty="Hali foydalanilmagan."
        >
          {usage.data.map((u) => (
            <tr key={`${u.day}${u.kind}${u.provider}`} className="tabular-nums">
              <td>{u.day}</td>
              <td>{kindName(u.kind)}</td>
              <td>{u.provider}</td>
              <td>{u.calls}</td>
              <td>{u.failures}</td>
              <td>{u.inputTokens}</td>
              <td>{u.outputTokens}</td>
              <td>{Math.round(u.averageMs)}</td>
            </tr>
          ))}
        </Table>
      )}
    </Page>
  );
}
