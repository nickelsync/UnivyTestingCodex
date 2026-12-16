'use client';

import { startTransition, useActionState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';

type Notice = 'invalidProfile' | 'invalidAvatar' | 'failed' | 'password' | 'ownershipTransferRequired';

function subscribe(listener: () => void) {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function AccountForm({ action, label, children, danger }: {
  action: (form: FormData) => Promise<Notice>;
  label: string;
  children: ReactNode;
  danger?: boolean;
}) {
  const t = useTranslations('profile');
  const [notice, submit, pending] = useActionState<Notice | null, FormData>((_, form) => action(form), null);
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <form action={submit} onSubmit={(event) => {
      event.preventDefault();
      if (!online || pending) return;
      const form = new FormData(event.currentTarget);
      startTransition(() => submit(form));
    }} className="grid gap-3">
      {notice && <p role="alert" className="text-destructive">{t(notice)}</p>}
      {!online && <p role="status">{t('offline')}</p>}
      <fieldset disabled={pending || !online} className="grid min-w-0 gap-4">
        {children}
        <Button type="submit" variant={danger ? 'destructive' : 'default'} className="min-w-0 max-w-full justify-self-start whitespace-normal">
          {pending ? t('saving') : label}
        </Button>
      </fieldset>
    </form>
  );
}
