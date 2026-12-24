import { useState } from 'react';
import type { StaffProfile } from '@itla/shared-types';
import { request } from '../api';
import { useAction } from '../hooks';
import { CARD, ErrorNote, Field, INPUT, PRIMARY } from '../ui';

export function LoginPage({ onLogin }: { onLogin: (staff: StaffProfile) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, run } = useAction();
  return (
    <main className="grid min-h-full place-items-center p-4">
      <form
        className={`${CARD} w-full max-w-sm space-y-4`}
        onSubmit={(event) => {
          event.preventDefault();
          void run(async () =>
            onLogin((await request<StaffProfile>('POST', '/auth/login', { email, password })).data),
          );
        }}
      >
        <h1 className="text-xl font-semibold">IT LIVE: xodimlar uchun kirish</h1>
        <Field label="E-pochta">
          {(id) => (
            <input
              id={id}
              type="email"
              required
              autoComplete="username"
              className={INPUT}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label="Parol">
          {(id) => (
            <input
              id={id}
              type="password"
              required
              autoComplete="current-password"
              className={INPUT}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <ErrorNote>{error}</ErrorNote>
        <button type="submit" className={`${PRIMARY} w-full`} disabled={busy}>
          Kirish
        </button>
      </form>
    </main>
  );
}
