import { hasPermission, LEAD_STATUSES, type AdminLead, type StaffProfile } from '@itla/shared-types';
import { request } from '../api';
import { useAction, usePages } from '../hooks';
import { DANGER, formatDate, INPUT, Page, SECONDARY, Table } from '../ui';

const STATUS: Record<AdminLead['status'], string> = {
  NEW: 'Yangi',
  CONTACTED: "Bog'lanildi",
  QUALIFIED: 'Mos keladi',
  CONVERTED: "O'quvchi bo'ldi",
  LOST: 'Yopildi',
};

export function LeadsPage({ staff }: { staff: StaffProfile }) {
  const { data, error, reload, more } = usePages<AdminLead>('/leads');
  const { busy, error: actionError, run } = useAction();
  const change = (action: () => Promise<unknown>) => void run(action).then(reload);
  return (
    <Page title="So'rovlar" error={error ?? actionError} loading={!data}>
      <p className="text-sm text-on-surface-muted">
        Bu shaxsiy ma'lumotlar. Ro'yxatni ochish ham jurnalga yoziladi. Muddati tugagan so'rovlar avtomatik
        o'chiriladi.
      </p>
      <Table
        head={['Vaqt', "So'rov", 'Kim', 'Aloqa', "O'quvchi", 'Qulay vaqt, izoh', 'Holat', "O'chirish"]}
        empty="Hali so'rov yo'q."
      >
        {(data ?? []).map((lead) => (
          <tr key={lead.id}>
            <td>
              {formatDate(lead.createdAt)}
              <br />
              <span className="text-xs text-on-surface-muted">
                {formatDate(lead.expiresAt)} gacha saqlanadi
              </span>
            </td>
            <td>{lead.kind === 'trial-lesson' ? 'Sinov darsi' : "Bog'lanish"}</td>
            <td>
              {lead.contactName} ({lead.preferredLocale})
            </td>
            <td>
              {lead.phone && <div>{lead.phone}</div>}
              {lead.email && <div>{lead.email}</div>}
            </td>
            <td>{[lead.studentAgeBand, lead.courseTitle].filter(Boolean).join(', ') || '–'}</td>
            <td className="max-w-xs [overflow-wrap:anywhere]">
              {[lead.preferredTime, lead.note].filter(Boolean).join('. ') || '–'}
            </td>
            <td>
              <select
                aria-label={`Holat: ${lead.contactName}`}
                className={`${INPUT} mt-0 w-40`}
                value={lead.status}
                disabled={busy}
                onChange={(e) =>
                  change(() => request('PATCH', `/leads/${lead.id}`, { status: e.target.value }))
                }
              >
                {LEAD_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {STATUS[status]}
                  </option>
                ))}
              </select>
            </td>
            <td>
              {hasPermission(staff.role, 'deleteLeads') && (
                <button
                  type="button"
                  className={DANGER}
                  disabled={busy}
                  onClick={() => {
                    if (
                      window.confirm(
                        `${lead.contactName} so'rovi butunlay o'chirilsinmi? Buni qaytarib bo'lmaydi.`,
                      )
                    ) {
                      change(() => request('DELETE', `/leads/${lead.id}`));
                    }
                  }}
                >
                  O'chirish
                </button>
              )}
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
