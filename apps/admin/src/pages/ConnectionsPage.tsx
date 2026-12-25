import { useState } from 'react';
import type { AdminOverview, NotificationCheck, ProviderCheck, ProviderStatus } from '@itla/shared-types';
import { request } from '../api';
import { useAction, useLoad } from '../hooks';
import { kindName, reasonText } from '../labels';
import { ProvidersTable } from '../ProvidersTable';
import { Badge, CARD, ErrorNote, formatDate, Page, SECONDARY } from '../ui';

function Notifications({ status, reload }: { status: AdminOverview['notifications']; reload: () => void }) {
  const { busy, error, run } = useAction();
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const test = async () => {
    const { data } = await request<NotificationCheck>('POST', '/notifications/test');
    setResult({
      ok: data.ok,
      text: data.ok ? 'Telegram xabarni qabul qilganini tasdiqladi.' : reasonText(data.reason),
    });
  };
  return (
    <div className={`${CARD} max-w-3xl space-y-3`}>
      <p>
        {status.configured ? (
          <Badge tone={status.lastDeliveredAt ? 'good' : 'warn'}>
            {status.lastDeliveredAt
              ? `Oxirgi tasdiqlangan xabar: ${formatDate(status.lastDeliveredAt)}`
              : 'Sozlangan, hali xabar yetkazilmagan'}
          </Badge>
        ) : (
          <Badge>Sozlanmagan</Badge>
        )}
      </p>
      <p className="text-sm text-on-surface-muted">
        Har bir yangi so'rov haqida Telegram'ga qisqa xabar keladi: faqat so'rov turi va shu panelga havola.
        Ism va telefon yuborilmaydi. Kanal va ochiq guruhlarga xabar yuborilmaydi.
      </p>
      {status.missing.length > 0 && (
        <div className="text-sm">
          <p>
            Serverdagi <code>.env</code> faylida yetishmaydi: <code>{status.missing.join(', ')}</code>
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-on-surface-muted">
            <li>Telegram'da @BotFather orqali bot yarating va tokenni .env fayliga o'zingiz yozing.</li>
            <li>Botni xodimlarning yopiq guruhiga qo'shing yoki unga shaxsan yozing.</li>
            <li>Chat raqamini (@nom emas) .env fayliga yozing va serverni qayta ishga tushiring.</li>
          </ol>
        </div>
      )}
      {(status.pending > 0 || status.failed > 0) && (
        <p className="text-sm">
          Navbatda: {status.pending}, yetkazilmagan: {status.failed}
        </p>
      )}
      <ErrorNote>{error}</ErrorNote>
      {result && (
        <p role="status" className="text-sm">
          <Badge tone={result.ok ? 'good' : 'bad'}>{result.ok ? 'Yuborildi' : 'Xato'}</Badge> {result.text}
        </p>
      )}
      {status.configured && (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={SECONDARY} disabled={busy} onClick={() => void run(test)}>
            Sinov xabarini yuborish
          </button>
          {status.failed > 0 && (
            <button
              type="button"
              className={SECONDARY}
              disabled={busy}
              onClick={() => void run(() => request('POST', '/notifications/retry')).then(reload)}
            >
              Yetkazilmaganlarni qayta yuborish
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Which outside services the receptionist uses, and whether they really answer. */
export function ConnectionsPage() {
  const { data, error, reload } = useLoad<AdminOverview>('/overview');
  const { busy, error: actionError, run } = useAction();
  const [result, setResult] = useState<string | null>(null);
  const check = async ({ kind }: ProviderStatus) => {
    const answer = await request<ProviderCheck>('POST', `/providers/${kind}/check`);
    setResult(
      `${kindName(kind)}: ${answer.data.ok ? `ishladi, ${answer.data.ms} ms` : reasonText(answer.data.reason)}`,
    );
  };
  return (
    <Page title="Ulanishlar" error={error ?? actionError} loading={!data}>
      {data && (
        <>
          <h2 className="text-lg font-semibold">Sun'iy intellekt va ovoz</h2>
          <ProvidersTable
            providers={data.providers}
            action={(provider) =>
              provider.configured && (
                <button
                  type="button"
                  className={SECONDARY}
                  disabled={busy}
                  aria-label={`Tekshirish: ${kindName(provider.kind)}`}
                  onClick={() => void run(() => check(provider)).then(reload)}
                >
                  Tekshirish
                </button>
              )
            }
          />
          {result && <p role="status">{result}</p>}
          <p className="max-w-3xl text-sm text-on-surface-muted">
            Provayder, model, ovoz va kalitlar faqat serverdagi <code>.env</code> faylida o'zgartiriladi va bu
            yerda ko'rsatilmaydi. Nima yozish kerakligi <code>.env.example</code> faylida tushuntirilgan.
            Tekshirish provayderga bitta kichik haqiqiy so'rov yuboradi, u hisobingizdan yechilishi mumkin.
          </p>
          <h2 className="text-lg font-semibold">Yangi so'rovlar haqida xabar (Telegram)</h2>
          <Notifications status={data.notifications} reload={reload} />
        </>
      )}
    </Page>
  );
}
