import type { AdminError } from '@itla/shared-types';
import { useLoad } from '../hooks';
import { kindName, reasonText } from '../labels';
import { Badge, formatDate, Page, SECONDARY, Table } from '../ui';

const SOURCE: Record<AdminError['source'], string> = {
  provider: 'Tashqi xizmat',
  notification: 'Xabarnoma',
  server: 'Server',
};
const NOTIFICATION: Record<string, string> = {
  PENDING: 'qayta uriniladi',
  FAILED: 'yetkazilmadi',
  DELIVERED: 'keyin yetkazildi',
};

function subject({ source, subject: text }: AdminError): string {
  if (source === 'notification') return NOTIFICATION[text] ?? text;
  if (source === 'server') return `so'rov raqami ${text}`;
  const [kind = '', ...provider] = text.split(' ');
  return `${kindName(kind)}, ${provider.join(' ')}`;
}

export function ErrorsPage() {
  const { data, error, reload } = useLoad<AdminError[]>('/errors');
  return (
    <Page
      title="Xatolar jurnali"
      error={error}
      loading={!data}
      action={
        <button type="button" className={SECONDARY} onClick={reload}>
          Yangilash
        </button>
      }
    >
      <p className="max-w-3xl text-sm text-on-surface-muted">
        Oxirgi 30 kun, ko'pi bilan 200 ta yozuv. Tashrif buyuruvchining matni bu yerga yozilmaydi. Server
        xatosining tafsiloti server jurnalida, so'rov raqami bo'yicha topiladi.
      </p>
      <Table head={['Vaqt', 'Manba', 'Nima', 'Sabab']} empty="Xato qayd etilmagan.">
        {(data ?? []).map((entry) => (
          <tr key={entry.id}>
            <td className="whitespace-nowrap">{formatDate(entry.at)}</td>
            <td>
              <Badge tone={entry.source === 'server' ? 'bad' : 'warn'}>{SOURCE[entry.source]}</Badge>
            </td>
            <td className="[overflow-wrap:anywhere]">{subject(entry)}</td>
            <td>{reasonText(entry.reason)}</td>
          </tr>
        ))}
      </Table>
    </Page>
  );
}
