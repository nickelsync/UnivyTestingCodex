'use client';

import { startTransition, useActionState, useState, useSyncExternalStore, type FormEvent } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { submitAuth } from './actions';
import type { AuthMode } from './form-state';

const subscribe = () => () => {};
const clientReady = () => true;
const serverReady = () => false;

export function AuthForm({ mode }: { mode: AuthMode }) {
  const t = useTranslations('auth');
  const locale = useLocale();
  const [state, action, pending] = useActionState(submitAuth.bind(null, mode, locale), {});
  const [visible, setVisible] = useState(false);
  const [values, setValues] = useState({ email: '', password: '', confirmation: '' });
  const ready = useSyncExternalStore(subscribe, clientReady, serverReady);
  const needsPassword = mode === 'login' || mode === 'register' || mode === 'update';
  const needsConfirmation = mode === 'register' || mode === 'update';
  const fields = [
    ...(mode === 'update' ? [] : ['email'] as const),
    ...(needsPassword ? ['password'] as const : []),
    ...(needsConfirmation ? ['confirmation'] as const : []),
  ];

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData();
    for (const name of fields) data.set(name, values[name]);
    startTransition(() => action(data));
  }

  return (
    <>
      <form action={action} onSubmit={submit} noValidate>
        <fieldset disabled={!ready} className="grid min-w-0 gap-5">
        {fields.map((name) => {
          const error = state.field === name ? state.error : undefined;
          return (
            <div key={name} className="grid gap-2">
              <label htmlFor={name} className="text-label font-semibold">{t(name)}</label>
              <input
                className="min-h-touch w-full rounded-md border border-input bg-background px-3 aria-invalid:border-destructive"
                id={name}
                name={name}
                value={values[name]}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setValues((previous) => ({ ...previous, [name]: value }));
                }}
                type={name === 'email' ? 'email' : visible ? 'text' : 'password'}
                autoComplete={name === 'email' ? 'email' : mode === 'login' ? 'current-password' : 'new-password'}
                required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? name + '-error' : undefined}
              />
              {error && <p id={name + '-error'} role="alert" className="text-label text-destructive">{t(error)}</p>}
            </div>
          );
        })}
        {needsPassword && (
          <Button variant="ghost" className="justify-self-start px-0" onClick={() => setVisible(!visible)}>
            {t(visible ? 'hidePassword' : 'showPassword')}
          </Button>
        )}
        {state.error && !state.field && <p role="alert" className="text-destructive">{t(state.error)}</p>}
        {state.notice && <p role="status" className="text-muted-foreground">{t(state.notice)}</p>}
        <Button type="submit" disabled={pending}>{t(pending ? 'pending' : `${mode}Action`)}</Button>
        </fieldset>
      </form>
      <nav className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-label">
        {mode === 'login' ? (
          <>
            <Link className="text-accent-text underline" href="/register">{t('registerAction')}</Link>
            <Link className="text-accent-text underline" href="/reset-password">{t('resetTitle')}</Link>
            <Link className="text-accent-text underline" href="/verify-email">{t('verifyTitle')}</Link>
          </>
        ) : (
          <Link className="text-accent-text underline" href="/login">{t('loginAction')}</Link>
        )}
      </nav>
    </>
  );
}
