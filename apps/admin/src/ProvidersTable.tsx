import type { ReactNode } from 'react';
import type { AdminOverview, ProviderStatus } from '@itla/shared-types';
import { kindName, reasonText } from './labels';
import { Badge, formatDate, Table } from './ui';

type Provider = AdminOverview['providers'][number];

/** "Works" only after a real call has worked: a key in the settings proves nothing. */
function State({ provider }: { provider: Provider }) {
  const { selected, missing, configured, lastCall } = provider;
  if (missing.length > 0) {
    return (
      <>
        <Badge tone="bad">O'chirilgan: sozlama yetishmaydi</Badge>
        <p className="mt-1 text-xs">
          <code>{missing.join(', ')}</code>
        </p>
      </>
    );
  }
  if (!configured) return <Badge>{selected ? 'Ishga tushmagan' : 'Tanlanmagan'}</Badge>;
  if (!lastCall) return <Badge tone="warn">Sozlangan, hali tekshirilmagan</Badge>;
  return (
    <>
      <Badge tone={lastCall.outcome === 'ok' ? 'good' : 'bad'}>{reasonText(lastCall.outcome)}</Badge>
      <p className="mt-1 text-xs text-on-surface-muted">oxirgi chaqiruv: {formatDate(lastCall.at)}</p>
    </>
  );
}

export function ProvidersTable({
  providers,
  action,
}: {
  providers: Provider[];
  action?: (provider: ProviderStatus) => ReactNode;
}) {
  return (
    <Table head={['Vazifa', 'Provayder', 'Holat', ...(action ? ['Tekshirish'] : [])]} empty="">
      {providers.map((provider) => (
        <tr key={provider.kind}>
          <td>{kindName(provider.kind)}</td>
          <td>{provider.id ?? provider.selected ?? "yo'q"}</td>
          <td>
            <State provider={provider} />
          </td>
          {action && <td>{action(provider)}</td>}
        </tr>
      ))}
    </Table>
  );
}
