import { useState } from 'react';
import {
  hasPermission,
  TOUR_LIMITS,
  type AdminRoom,
  type Locale,
  type StaffProfile,
  type TourOrder,
} from '@itla/shared-types';
import { request, tourSpeechUrl } from '../api';
import { useAction, useLoad } from '../hooks';
import { canAddPart, fromForm, moveStop, toForm, type RoomField, type RoomForm } from '../room-form';
import {
  Badge,
  CARD,
  Check,
  ErrorNote,
  Field,
  INPUT,
  LANGUAGES,
  LocalizedField,
  Page,
  PRIMARY,
  SECONDARY,
  Table,
} from '../ui';

const LABEL: Record<RoomField, string> = {
  name: 'Nomi',
  description: 'Tavsif',
  explanation: 'Tushuntirish',
  guideAt: 'Administrator turadigan joy',
};
const TEXT_PROBLEM = "uch tilda to'ldirilishi va belgilangan uzunlikdan oshmasligi kerak.";
const PROBLEM: Record<RoomField, string> = {
  name: TEXT_PROBLEM,
  description: TEXT_PROBLEM,
  explanation: TEXT_PROBLEM,
  guideAt: "X va Z ikkalasi ham bino ichidagi son bo'lishi kerak.",
};
const nameOf = (room: AdminRoom) => (room.name ?? room.standard.name).uz;
const isChanged = (room: AdminRoom) =>
  [room.name, room.description, room.explanation, room.guideAt].some((value) => value !== null);

/** What visitors hear, spoken by the connected voice. Each sentence is made once and then kept by the server. */
function Listen({ room }: { room: AdminRoom }) {
  const [locale, setLocale] = useState<Locale>('uz');
  const [failed, setFailed] = useState(false);
  const parts = room.explanation ?? room.standard.explanation;
  return (
    <section className={`${CARD} space-y-3`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-semibold">Saqlangan matnni eshitish</h2>
        <Field label="Til">
          {(id) => (
            <select
              id={id}
              className={INPUT}
              value={locale}
              onChange={(e) => {
                setLocale(e.target.value as Locale);
                setFailed(false);
              }}
            >
              {(Object.keys(LANGUAGES) as Locale[]).map((l) => (
                <option key={l} value={l}>
                  {LANGUAGES[l]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <ErrorNote>
        {failed
          ? "Ovoz chiqmadi. Ovoz xizmati ulanganini «Ulanishlar» bo'limida tekshiring; xona sayohatdan chiqarilgan bo'lsa ham ovoz berilmaydi."
          : null}
      </ErrorNote>
      <ol className="space-y-2">
        {parts.map((part, i) => {
          const url = tourSpeechUrl(room.id, i, locale, part[locale]);
          return (
            <li key={url} className="flex flex-wrap items-center gap-3 text-sm">
              <audio controls preload="none" src={url} className="h-9" onError={() => setFailed(true)} />
              <span lang={locale} className="min-w-60 flex-1">
                {part[locale]}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function RoomEditor({
  room,
  canEdit,
  onSaved,
  onBack,
}: {
  room: AdminRoom;
  canEdit: boolean;
  onSaved: (room: AdminRoom) => void;
  onBack: () => void;
}) {
  const [form, setForm] = useState(() => toForm(room));
  const [saved, setSaved] = useState(false);
  const { busy, error, run, setError } = useAction();
  const set = (change: Partial<RoomForm>) => {
    setForm((f) => ({ ...f, ...change }));
    setSaved(false);
  };
  const { standard } = room;

  return (
    <Page
      title={nameOf(room)}
      action={
        <button type="button" className={SECONDARY} onClick={onBack}>
          Ro'yxatga qaytish
        </button>
      }
    >
      <form
        noValidate
        className={`${CARD} space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          const result = fromForm(form, room);
          if ('wrong' in result) {
            setError(result.wrong.map((field) => `${LABEL[field]}: ${PROBLEM[field]}`).join(' '));
            return;
          }
          void run(async () => {
            const { data } = await request<AdminRoom>('PUT', `/rooms/${room.id}`, result.input);
            setForm(toForm(data));
            onSaved(data);
          }).then(setSaved);
        }}
      >
        <p className="text-sm text-on-surface-muted">
          Faqat tasdiqlangan ma'lumotni yozing: administrator bu matnni barcha tashrifchilarga aytadi.
        </p>
        <fieldset disabled={!canEdit} className="space-y-4">
          <LocalizedField label={LABEL.name} value={form.name} onChange={(name) => set({ name })} />
          <LocalizedField
            label={LABEL.description}
            hint={`Xona kartasida va suhbatda ko'rinadi. Ko'pi bilan ${TOUR_LIMITS.maxDescriptionChars} belgi.`}
            rows={3}
            value={form.description}
            onChange={(description) => set({ description })}
          />
          {room.tour && (
            <>
              <div className="space-y-3">
                <h2 className="font-semibold">Ovozli tushuntirish</h2>
                <p className="text-xs text-on-surface-muted">
                  Har bir qism bir-ikki gap bo'lsin (ko'pi bilan {TOUR_LIMITS.maxPartChars} belgi). Xonadagi
                  narsaga ishora qism raqamiga bog'langan: 2-qism aytilganda administrator 2-qismga
                  biriktirilgan narsani ko'rsatadi.
                </p>
                {form.explanation.map((part, i) => (
                  <div key={i} className="space-y-1">
                    <LocalizedField
                      label={`${i + 1}-qism`}
                      rows={3}
                      value={part}
                      onChange={(value) =>
                        set({ explanation: form.explanation.map((p, k) => (k === i ? value : p)) })
                      }
                    />
                    {form.explanation.length > 1 && (
                      <button
                        type="button"
                        className="text-sm text-on-surface-muted underline underline-offset-4"
                        onClick={() => set({ explanation: form.explanation.filter((_, k) => k !== i) })}
                      >
                        {i + 1}-qismni olib tashlash
                      </button>
                    )}
                  </div>
                ))}
                {canAddPart(form) && (
                  <button
                    type="button"
                    className={SECONDARY}
                    onClick={() => set({ explanation: [...form.explanation, { uz: '', ru: '', en: '' }] })}
                  >
                    Qism qo'shish
                  </button>
                )}
              </div>
              <fieldset>
                <legend className="font-semibold">{LABEL.guideAt}</legend>
                <p className="mt-1 text-xs text-on-surface-muted">
                  Bino rejasidagi nuqta, metrda. Bo'sh qoldirilsa, sinab ko'rilgan joy ishlatiladi
                  {standard.guideAt && ` (X ${standard.guideAt.x}, Z ${standard.guideAt.z})`}. Yangi nuqta
                  bo'sh polda va tashrifchidan 0,9 – 4 metr narida bo'lishi kerak, buni server tekshiradi.
                </p>
                <div className="mt-2 flex gap-3">
                  {(['guideX', 'guideZ'] as const).map((key) => (
                    <Field key={key} label={key === 'guideX' ? 'X' : 'Z'}>
                      {(id) => (
                        <input
                          id={id}
                          inputMode="decimal"
                          className={`${INPUT} max-w-32`}
                          value={form[key]}
                          onChange={(e) => set({ [key]: e.target.value })}
                        />
                      )}
                    </Field>
                  ))}
                </div>
              </fieldset>
            </>
          )}
        </fieldset>
        <ErrorNote>{error}</ErrorNote>
        {canEdit ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" className={PRIMARY} disabled={busy}>
              Saqlash
            </button>
            <button
              type="button"
              className={SECONDARY}
              onClick={() =>
                set(toForm({ ...room, name: null, description: null, explanation: null, guideAt: null }))
              }
            >
              Dastlabki matnlarni qaytarish
            </button>
            {saved && <span role="status">Saqlandi, saytda darhol ko'rinadi</span>}
          </div>
        ) : (
          <p className="text-sm text-on-surface-muted">O'zgartirish uchun administrator huquqi kerak.</p>
        )}
      </form>
      {room.tour && <Listen room={room} />}
    </Page>
  );
}

function OrderTable({
  rooms,
  canEdit,
  onOpen,
  onSaved,
}: {
  rooms: AdminRoom[];
  canEdit: boolean;
  onOpen: (id: AdminRoom['id']) => void;
  onSaved: (rooms: AdminRoom[]) => void;
}) {
  const saved = rooms.flatMap(({ id, tour }) => (tour ? [{ roomId: id, included: tour.included }] : []));
  const [stops, setStops] = useState<TourOrder['stops']>(saved);
  const { busy, error, run } = useAction();
  const changed = JSON.stringify(stops) !== JSON.stringify(saved);
  const roomOf = (id: string) => rooms.find((room) => room.id === id)!;
  const others = rooms.filter((room) => !room.tour);

  const name = (room: AdminRoom) => (
    <button
      type="button"
      className="text-left font-medium underline underline-offset-4"
      onClick={() => onOpen(room.id)}
    >
      {nameOf(room)}
    </button>
  );
  const state = (room: AdminRoom) =>
    isChanged(room) ? <Badge tone="good">O'zgartirilgan</Badge> : <Badge>Dastlabki matn</Badge>;

  return (
    <>
      <p className="max-w-3xl text-sm text-on-surface-muted">
        Administrator xonalarni shu tartibda yurib ko'rsatadi. Tartib binodagi yo'lga mos bo'lsin, aks holda
        tashrifchi keraksiz uzoq yuradi.
      </p>
      <Table head={['№', 'Xona', 'Matnlar', 'Sayohatda', 'Tartib']} empty="Xonalar yo'q">
        {stops.map(({ roomId, included }, i) => {
          const room = roomOf(roomId);
          return (
            <tr key={roomId} className={included ? '' : 'opacity-60'}>
              <td className="tabular-nums">{i + 1}</td>
              <td>{name(room)}</td>
              <td>{state(room)}</td>
              <td>
                <Check
                  label="Ko'rsatilsin"
                  checked={included}
                  disabled={!canEdit}
                  onChange={(on) => setStops(stops.map((s, k) => (k === i ? { ...s, included: on } : s)))}
                />
              </td>
              <td className="whitespace-nowrap">
                {([-1, 1] as const).map((by) => (
                  <button
                    key={by}
                    type="button"
                    aria-label={`${nameOf(room)}: ${by < 0 ? 'yuqoriga' : 'pastga'}`}
                    disabled={!canEdit || (by < 0 ? i === 0 : i === stops.length - 1)}
                    className="size-9 rounded-control hover:bg-surface-2 disabled:opacity-30"
                    onClick={() => setStops(moveStop(stops, i, by))}
                  >
                    {by < 0 ? '↑' : '↓'}
                  </button>
                ))}
              </td>
            </tr>
          );
        })}
      </Table>
      <ErrorNote>{error}</ErrorNote>
      {changed && (
        <div className="flex gap-3">
          <button
            type="button"
            className={PRIMARY}
            disabled={busy || !stops.some((stop) => stop.included)}
            onClick={() =>
              void run(async () =>
                onSaved((await request<AdminRoom[]>('PUT', '/tour', { stops } satisfies TourOrder)).data),
              )
            }
          >
            Tartibni saqlash
          </button>
          <button type="button" className={SECONDARY} onClick={() => setStops(saved)}>
            Bekor qilish
          </button>
        </div>
      )}
      {others.length > 0 && (
        <>
          <h2 className="font-semibold">Bekati yo'q joylar</h2>
          <Table head={['Joy', 'Matnlar']} empty="">
            {others.map((room) => (
              <tr key={room.id}>
                <td>{name(room)}</td>
                <td>{state(room)}</td>
              </tr>
            ))}
          </Table>
        </>
      )}
    </>
  );
}

export function RoomsPage({ staff }: { staff: StaffProfile }) {
  const { data, error } = useLoad<AdminRoom[]>('/rooms');
  // The answer to a change is the new state; asking again would only flicker.
  const [changed, setChanged] = useState<AdminRoom[] | null>(null);
  const [openId, setOpenId] = useState<AdminRoom['id'] | null>(null);
  const rooms = changed ?? data;
  const canEdit = hasPermission(staff.role, 'publishContent');
  const open = rooms?.find((room) => room.id === openId);

  if (rooms && open) {
    return (
      <RoomEditor
        room={open}
        canEdit={canEdit}
        onBack={() => setOpenId(null)}
        onSaved={(saved) => setChanged(rooms.map((room) => (room.id === saved.id ? saved : room)))}
      />
    );
  }
  return (
    <Page title="Xonalar va sayohat" error={error} loading={!rooms}>
      {rooms && (
        <OrderTable
          key={JSON.stringify(rooms.map((room) => room.tour))}
          rooms={rooms}
          canEdit={canEdit}
          onOpen={setOpenId}
          onSaved={setChanged}
        />
      )}
    </Page>
  );
}
