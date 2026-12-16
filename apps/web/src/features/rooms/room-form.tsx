'use client';

import { startTransition, useActionState, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { useOnline } from '@/lib/use-online';
import type { roomAction } from './actions';

export function RoomForm({ action, label, children, secondary, focusTarget }: {
  action: (form: FormData) => ReturnType<typeof roomAction>;
  label: string;
  children?: ReactNode;
  secondary?: boolean;
  focusTarget?: string;
}) {
  const t = useTranslations('rooms');
  const online = useOnline();
  const [result, submit, pending] = useActionState<Awaited<ReturnType<typeof roomAction>> | null, FormData>(
    (_previous, form) => action(form), null,
  );
  return (
    <form action={submit} className="min-w-0 space-y-2" onSubmit={(event) => {
      event.preventDefault();
      if (online && !pending) {
        const form = new FormData(event.currentTarget);
        if (focusTarget && event.currentTarget.contains(document.activeElement)) {
          // Move focus before the pending fieldset or the refreshed page removes the control.
          document.getElementById(focusTarget)?.focus();
        }
        startTransition(() => submit(form));
      }
    }}>
      <fieldset disabled={!online || pending} className="grid min-w-0 justify-items-start gap-3 [&>label]:w-full">
        {children}
        <Button type="submit" variant={secondary ? 'outline' : 'default'}>{pending ? t('saving') : label}</Button>
      </fieldset>
      {!online && <p role="status">{t('offline')}</p>}
      {result && ('code' in result
        ? <label className="grid gap-1 text-label" role="status">{t('issuedCode')}<input className="w-full rounded-md border bg-background px-3 py-2 font-mono" value={result.code} readOnly /></label>
        : <p role={result.notice === 'saved' || result.notice === 'requested' ? 'status' : 'alert'}>{t(result.notice)}</p>)}
    </form>
  );
}
