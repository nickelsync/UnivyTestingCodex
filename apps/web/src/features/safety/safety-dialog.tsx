'use client';

import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Dialog } from 'radix-ui';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/features/profile/profile-card';
import { useRouter } from '@/i18n/navigation';
import { useOnline } from '@/lib/use-online';
import { submitSafety } from './actions';

export function SafetyDialog({ action, id, name, focusAfterRemoval }: {
  action: Parameters<typeof submitSafety>[0];
  id: string;
  name: string;
  focusAfterRemoval?: string;
}) {
  const t = useTranslations('safety');
  const router = useRouter();
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState('');
  const [result, setResult] = useState<'saved' | 'failed' | 'invalidReason'>();
  const saving = useRef(false);
  const removedTrigger = useRef(false);

  return (
    <Dialog.Root open={open} onOpenChange={(next) => {
      if (saving.current) return;
      if (next) {
        removedTrigger.current = false;
        setResult(undefined);
        setReason('');
      }
      setOpen(next);
    }}>
      <Dialog.Trigger asChild><Button variant="outline">{t(action)}</Button></Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-background/80" />
        <Dialog.Content
          className="fixed top-1/2 inset-x-4 z-50 mx-auto max-h-[85dvh] max-w-md -translate-y-1/2 space-y-4 overflow-y-auto rounded-xl border bg-surface p-5"
          onCloseAutoFocus={(event) => {
            if (!removedTrigger.current || !focusAfterRemoval) return;
            const heading = document.getElementById(focusAfterRemoval);
            if (!heading) return;
            event.preventDefault();
            heading.focus();
          }}
        >
          <Dialog.Title className="break-words text-heading font-bold">{t(`${action}Title`, { name })}</Dialog.Title>
          <Dialog.Description className="text-muted-foreground">{t(`${action}Description`)}</Dialog.Description>
          <form className="grid gap-4" action={async (form) => {
            if (saving.current || !navigator.onLine) return;
            saving.current = true;
            setPending(true);
            setResult(undefined);
            try {
              const outcome = await submitSafety(action, id, form.get('reason'));
              setResult(outcome);
              if (outcome !== 'saved' || action === 'report') return;
              removedTrigger.current = action === 'unmatch' || action === 'unblock';
              setOpen(false);
              if (action === 'block') router.replace('/settings#blocked-users');
              else router.refresh();
            } catch {
              setResult('failed');
            } finally {
              saving.current = false;
              setPending(false);
            }
          }}>
            {action === 'report' && result !== 'saved' && <label className="grid gap-2">{t('reason')}
              <textarea name="reason" required maxLength={1000} rows={4} className={inputClass} value={reason} onChange={(event) => setReason(event.target.value)} />
            </label>}
            {!online && <p role="status">{t('offline')}</p>}
            {result && <p role={result === 'saved' ? 'status' : 'alert'}>{t(result)}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <Dialog.Close asChild><Button variant="outline" disabled={pending}>{t(result === 'saved' ? 'done' : 'cancel')}</Button></Dialog.Close>
              {result !== 'saved' && <Button type="submit" variant={action === 'block' || action === 'unmatch' ? 'destructive' : 'default'} disabled={pending || !online}>
                {t(pending ? 'saving' : action)}
              </Button>}
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
